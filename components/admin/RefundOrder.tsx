"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { OrderDetail, PaidWith, RefundResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { formatAmount, formatInstant } from "./format";
import { PROVIDER, refundedText, refundMessage, unknownRefund } from "./refund-text";
import RefundOutcome, { ONLY_CANCEL } from "./RefundOutcome";

type Props = {
  order: Pick<
    OrderDetail,
    "id" | "createdAt" | "total" | "foreign" | "customerName" | "transactionId" | "invoice" | "refund" | "refundedAt" | "refundHow" | "refundTransactionId"
  > & { paidWith: PaidWith | null; invoiceByHyp: boolean };
};

/** Sends the money back through Hyp or PayPal, whichever took it. "Annulée" is something else: a mark that moves no money. */
export default function RefundOrder({ order }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof refundMessage> | null>(null);
  /** After an unclear answer the button must not come back, whatever the page still says. */
  const [locked, setLocked] = useState(false);
  const sent = useRef(false);
  const amount = formatAmount((order.foreign ?? order).total, order.foreign?.currency ?? "ILS");
  const paidWith = order.paidWith ?? "hyp";
  const place = PROVIDER[paidWith];
  // "unknown" and "pending" may exist too: the reminder stays.
  const hasInvoice = ["sent", "unknown", "pending"].includes(order.invoice);

  async function refund() {
    if (sent.current) return; // a second click before the button is disabled
    sent.current = true;
    setBusy(true);
    setResult(null);
    const { status, data } = await adminRequest<RefundResult>(`orders/${encodeURIComponent(order.id)}/refund`, "POST", {
      amount: (order.foreign ?? order).total,
    });
    const refused = data !== null && "ok" in data && !data.ok && data.error === "refused";
    setLocked(!refused);
    sent.current = !refused;
    setResult(refundMessage(status, data, paidWith));
    setBusy(false);
    setAsking(false);
    router.refresh();
  }

  return (
    <section aria-labelledby="refund" className="panel p-4 sm:p-6">
      <h2 id="refund" className="font-semibold">Remboursement</h2>
      {order.refund === "refunded" ? (
        <p className="mt-3 text-sm text-muted">
          {amount}{order.refundedAt && `, le ${formatInstant(order.refundedAt)}`}. {order.refundHow && refundedText(order.refundHow, paidWith)}
          {order.refundTransactionId && ` Numéro du remboursement dans ${place} : ${order.refundTransactionId}.`}
        </p>
      ) : order.refund === "pending" ? (
        <p className="mt-3 text-sm text-muted">Remboursement en cours. Rechargez la page dans quelques minutes.</p>
      ) : order.refund === "unknown" ? (
        <>
          <p className="mt-3 text-sm text-danger">{unknownRefund(paidWith)}</p>
          <RefundOutcome
            orderId={order.id}
            amount={amount}
            transactionId={order.transactionId}
            paidWith={paidWith}
            onDone={(seen) => {
              // The only way back to the button after an unclear answer.
              setLocked(seen !== "nothing");
              sent.current = seen !== "nothing";
              setResult(seen === "nothing" ? { tone: "good", text: `C’est noté : rien n’a été remboursé.${paidWith === "hyp" ? ` ${ONLY_CANCEL}` : ""}` } : null);
              router.refresh();
            }}
            onStale={() => router.refresh()}
          />
        </>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">
            Rend l’argent au client, {paidWith === "paypal" ? "avec PayPal" : "sur la carte qui a payé"}. Pour sortir une commande des revenus sans rendre d’argent, utilisez
            « Marquer comme annulée ».
          </p>
          {!locked && (
            <button type="button" className="btn btn-quiet mt-4" disabled={busy} onClick={() => setAsking(true)}>
              Rembourser {amount}
            </button>
          )}
        </>
      )}
      <p role="status" className={`mt-2 text-sm empty:hidden ${result?.tone === "good" ? "text-ink" : "text-danger"}`}>
        {result && !(locked && (order.refund === "unknown" || order.refund === "refunded")) ? result.text : ""}
      </p>
      {asking && (
        <ConfirmDialog
          title={`Rembourser ${amount} ?`}
          confirmLabel={`Rembourser ${amount}`}
          cancelLabel="Ne pas rembourser"
          busy={busy}
          onConfirm={refund}
          onCancel={() => setAsking(false)}
        >
          {paidWith === "hyp" && (
            <p>
              <strong>Comparez avec Hyp avant de confirmer</strong> : le terminal sert aussi à d’autres ventes. Le numéro et le
              montant doivent être exactement les mêmes ; la date peut différer un peu.
            </p>
          )}
          <dl className="space-y-1 rounded-lg border border-line p-3 text-sm">
            {[
              [paidWith === "paypal" ? "Paiement PayPal" : "Transaction Hyp", order.transactionId ?? "inconnue"],
              ["Montant", amount],
              ["Date de la commande", formatInstant(order.createdAt)],
              ["Commande", order.id],
              ["Client", order.customerName ?? "coordonnées supprimées"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p>
            <strong>{amount}</strong> {paidWith === "paypal" ? "repartent vers le client, avec PayPal." : "repartent sur la carte du client, par Hyp."} <strong>Vous ne pourrez pas revenir en arrière.</strong>
          </p>
          {busy && <p role="status">{place} peut mettre jusqu’à 30 secondes à répondre. Ne fermez pas cette page.</p>}
          {hasInvoice && (
            <p>
              {order.invoiceByHyp
                ? "Hyp annonce créer lui-même la facture d’annulation. Vérifiez dans Hyp qu’elle existe bien."
                : "La facture n’est pas annulée automatiquement : faites-le dans Yeshinvoice."}
            </p>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
