/** Sends the e-mails that come some days after a purchase. Each has its switch in the settings, off by default. */
import "server-only";

import { SITE_BASE_URL } from "@/config/brand";
import { FOLLOW_UP_DAYS, FOLLOW_UP_LATE_DAYS, type FollowUp } from "@/config/follow-ups";
import { pickLocale } from "@/config/locales";
import { loadShop } from "@/lib/catalog/store";
import { query } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { renderFollowUp } from "@/lib/email/follow-up";
import { accessories } from "@/lib/products";
import type { CartLine, Customer } from "@/lib/hyp";

const SWITCHES = { tips: "tipsEmail", review: "reviewEmail" } as const;
const MAX_PER_RUN = 50;

const CLOCK = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jerusalem",
});

/** Sunday to Thursday, 9:00 to 18:00 in Jerusalem: never on Shabbat. Does not know the holidays. */
export function isSendingTime(now: Date): boolean {
  const parts = Object.fromEntries(CLOCK.formatToParts(now).map(({ type, value }) => [type, value]));
  const hour = Number(parts.hour);
  return !["Fri", "Sat"].includes(parts.weekday) && hour >= 9 && hour < 18;
}

type Due = { id: string; locale: string; items: CartLine[]; customer: Customer };

/**
 * Only orders with a machine, which both e-mails are about, paid since the switch was last turned on: turning it on never
 * writes to all the past buyers at once.
 */
const dueOrders = (kind: FollowUp) =>
  query<Due>(
    `SELECT id, locale, items, customer FROM orders
      WHERE status = 'paid' AND cancelled_at IS NULL AND customer IS NOT NULL
        AND refund = 'none' AND email <> 'skipped'
        AND paid_at <= now() - make_interval(days => $2)
        AND paid_at > now() - make_interval(days => $2 + $3)
        AND paid_at >= (SELECT max(at) FROM shop_history
                         WHERE subject = 'settings' AND field = $4 AND new_value = 'true')
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(items) AS line WHERE line->'product'->>'id' <> ALL ($6))
        AND NOT EXISTS (SELECT 1 FROM follow_ups WHERE order_id = orders.id AND kind = $1)
        AND NOT EXISTS (SELECT 1 FROM email_opt_outs WHERE email = lower(customer->>'email'))
      ORDER BY paid_at, id LIMIT $5`,
    [kind, FOLLOW_UP_DAYS[kind], FOLLOW_UP_LATE_DAYS, SWITCHES[kind], MAX_PER_RUN, accessories.map(({ id }) => id)],
  );

/**
 * Recorded before it is sent, so an order never gets the same e-mail twice. A
 * crash or an unclear answer can lose one; only a clear refusal is tried again.
 */
async function send(kind: FollowUp, order: Due, replyTo: string): Promise<void> {
  const [claim] = await query<{ token: string }>(
    "INSERT INTO follow_ups (order_id, kind) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING token",
    [order.id, kind],
  );
  if (!claim) return; // another container is on it

  const locale = pickLocale(order.locale);
  const unsubscribeUrl = `${SITE_BASE_URL}/api/unsubscribe?t=${claim.token}&l=${locale}`;
  const outcome = await sendEmail(
    {
      to: order.customer.email,
      replyTo,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      ...renderFollowUp(
        kind,
        {
          locale,
          firstName: order.customer.firstName,
          productIds: order.items.map(({ product }) => product.id),
        },
        unsubscribeUrl,
      ),
    },
    `follow-up/${claim.token}`,
  );
  if (outcome === "sent") return;
  console.error(`[orders] follow-up ${outcome}`, { orderId: order.id, kind });
  if (outcome === "failed") await query("DELETE FROM follow_ups WHERE token = $1", [claim.token]);
}

export async function sendFollowUps(): Promise<void> {
  if (!isSendingTime(new Date())) return;
  const { settings } = await loadShop();
  for (const kind of Object.keys(SWITCHES) as FollowUp[]) {
    if (!settings[SWITCHES[kind]]) continue;
    // Both e-mails invite the buyer to reply.
    if (!settings.orderCopyEmail) {
      console.error("[orders] no address for the replies, follow-up not sent", { kind });
      continue;
    }
    for (const order of await dueOrders(kind)) await send(kind, order, settings.orderCopyEmail);
  }
}

/**
 * Stops the e-mails to the buyer who received this link, for later orders too.
 * An unknown link is not an error, and the caller cannot tell: the answer must
 * not say who is a customer.
 */
export async function unsubscribe(token: string): Promise<void> {
  await query(
    `INSERT INTO email_opt_outs (email)
     SELECT lower(customer->>'email') FROM orders JOIN follow_ups ON order_id = id
      WHERE token::text = $1 AND customer IS NOT NULL
     ON CONFLICT DO NOTHING`,
    [token],
  );
}
