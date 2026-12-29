/**
 * Tells the shop about orders whose payment was never confirmed. Most are
 * abandoned checkouts, but a buyer who paid and closed the page looks the same,
 * and Hyp documents no way to ask.
 */
import "server-only";

import { SITE_BASE_URL } from "@/config/brand";
import { getOrderCopyEmail } from "@/lib/catalog";
import { shopDate } from "@/lib/catalog/dates";
import { transaction } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { escape } from "@/lib/email/layout";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import { money } from "@/lib/email/render";
import { formatPrice } from "@/lib/format-price";
import type { Customer } from "@/lib/hyp";
import { forgetAfter } from "./store";

/** Any fixed number no other lock uses, the same in every container. */
const REPORT_LOCK = 7_422_104;

type Row = {
  /** Another order of the same buyer attempt, which is paid. */
  twin_id: string | null;
  twin_with: "hyp" | "paypal" | null;
  has_paypal: boolean;
  /** Already in the list of the day before. */
  again: boolean;
  id: string; total_agorot: number; foreign_amounts: ForeignAmounts | null; created_at: Date; customer: Customer; erased_at: Date;
};

const MEANS = { hyp: "par carte", paypal: "avec PayPal" };

function remark({ twin_id, twin_with, has_paypal, again }: Pick<Row, "twin_id" | "twin_with" | "has_paypal" | "again">): string {
  if (twin_id) return `Même tentative d’achat que ${twin_id}, payée ${MEANS[twin_with ?? "hyp"]}`;
  return [again && "Rappel", has_paypal && "Page PayPal ouverte : regardez aussi dans PayPal"].filter(Boolean).join(". ");
}

/** Off unless switched on: an order that looks unpaid may have been paid. */
export const erasesUnpaidCustomers = () => process.env.DELETE_UNPAID_CUSTOMERS === "on";

const WHEN = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});
const DAY = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Asia/Jerusalem" });

function render(orders: Row[]) {
  const cell = (html: string) => `<td style="padding:8px 12px 8px 0;border-bottom:1px solid #e6ddd3;">${html}</td>`;
  const erases = erasesUnpaidCustomers();
  const headings = ["Commande", "Montant", "Heure", "Acheteur", "Remarque", ...(erases ? ["Coordonnées effacées le"] : [])];
  const rows = orders.map(
    ({ id, total_agorot, foreign_amounts, created_at, customer, erased_at, ...payments }) =>
      `<tr>${cell(`<a href="${SITE_BASE_URL}/admin/commandes/${id}" style="color:#c4521a;">${id}</a>`)}${[
        foreign_amounts ? formatPrice(foreign_amounts.total, foreign_amounts.currency, "fr") : money(total_agorot / 100),
        WHEN.format(created_at),
        `${customer.firstName} ${customer.lastName}`,
        remark(payments),
        ...(erases ? [DAY.format(erased_at)] : []),
      ]
        .map((text) => cell(escape(text)))
        .join("")}</tr>`,
  );
  const count = orders.length;
  return {
    subject: `${count} ${count > 1 ? "commandes non confirmées" : "commande non confirmée"} à vérifier dans Hyp`,
    html: `<!DOCTYPE html>
<html lang="fr"><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1c0f08;">
<p>Ces acheteurs ont ouvert la page de paiement, mais le site n’a reçu aucune confirmation.
La plupart ont simplement abandonné. Certains ont pu payer puis fermer la page.</p>
<p>Cherchez chaque numéro de commande dans Hyp. Si le paiement y figure, l’acheteur a payé
sans recevoir ni facture ni e-mail, et sa commande est à préparer.</p>
<p>Dans ce cas, cliquez sur le numéro pour ouvrir la commande dans l’admin, copiez-y le numéro de transaction de Hyp, puis cliquez
sur « Enregistrer le paiement ». La facture et l’e-mail partent alors, si la case reste cochée.</p>
${erases ? "<p>Faites-le avant la date d’effacement : ensuite, le site n’a plus les coordonnées de l’acheteur et ne peut plus envoyer sa facture.</p>\n" : ""}<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
<tr>${headings.map((h) => `<th align="left" style="padding:8px 12px 8px 0;">${h}</th>`).join("")}</tr>
${rows.join("\n")}
</table>
<p>Une commande encore non confirmée le lendemain est rappelée une fois.</p>
</body></html>`,
  };
}

/**
 * At most one e-mail a day. An order is listed once, and once more about a day
 * later if nobody has recorded its payment. Recorded after
 * Resend accepts it: a crash in between can repeat a list, never lose one.
 */
export async function reportUnconfirmed(): Promise<void> {
  await transaction(async (client) => {
    const { rows: lock } = await client.query<{ mine: boolean }>(
      "SELECT pg_try_advisory_xact_lock($1) AS mine",
      [REPORT_LOCK],
    );
    if (!lock[0].mine) return; // another container is on it

    const today = shopDate(new Date());
    const { rowCount: sentToday } = await client.query(
      "SELECT 1 FROM unconfirmed_reports WHERE day = $1",
      [today],
    );
    if (sentToday) return;

    const { rows: orders } = await client.query<Row>(
      `SELECT id, total_agorot, foreign_amounts, created_at, customer, ${forgetAfter("COALESCE(reported_at, now())")} AS erased_at,
              reported_at IS NOT NULL AS again,
              paypal_order_id IS NOT NULL AS has_paypal, twin_id, twin_with
         FROM orders LEFT JOIN LATERAL (
           SELECT paid.id AS twin_id, COALESCE(paid.paid_with, 'hyp') AS twin_with FROM orders AS paid
            WHERE paid.attempt_id = orders.attempt_id AND paid.status = 'paid' LIMIT 1) AS twin ON true
        WHERE status = 'created' AND customer IS NOT NULL
          AND (reported_at IS NULL OR (twin_id IS NULL
            AND reported_at BETWEEN now() - interval '44 hours' AND now() - interval '20 hours'))
          AND created_at < now() - interval '2 hours'
          AND created_at > now() - interval '60 days'
        ORDER BY again, created_at, id`,
    );
    if (orders.length === 0) return;

    const count = orders.length;
    const to = await getOrderCopyEmail();
    if (!to) {
      console.error("[orders] no address for the list of unconfirmed orders", { count });
      return;
    }
    const outcome = await sendEmail({ to, ...render(orders) }, `unconfirmed/${today}`);
    if (outcome !== "sent") {
      console.error(`[orders] list of unconfirmed orders ${outcome}, next try in an hour`, { count });
      return;
    }
    await client.query("INSERT INTO unconfirmed_reports (day) VALUES ($1)", [today]);
    await client.query("UPDATE orders SET reported_at = COALESCE(reported_at, now()) WHERE id = ANY($1)", [
      orders.map((order) => order.id),
    ]);
    console.info("[orders] list of unconfirmed orders sent", { count });
  });
}
