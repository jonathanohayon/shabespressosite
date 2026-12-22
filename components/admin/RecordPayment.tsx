"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { OrderSummary, RecordPaymentResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { formatInstant, formatMoney } from "./format";
import { needsAttention } from "./labels";

type Props = {
  /** Without a customer, the details were deleted: nothing can be sent. */
  order: Pick<OrderSummary, "id" | "createdAt" | "total" | "customerName">;
  /** As Hyp shows it; the order number is not on its transaction page. */
  description: string;
  /** The order is paid already: a card payment is then the second one, and nothing is sent. */
  paidWithPayPal: boolean;
};

/** Hyp's own numbers; the server applies the same rule. */
const TRANSACTION = /^[1-9]\d{3,14}$/;

const ERRORS: Record<Extract<RecordPaymentResult, { ok: false }>["error"], string> = {
  not_found: "Cette commande n’existe plus. Rien n’a été enregistré.",
  already_paid: "Cette commande est déjà payée. Rechargez la page.",
  invalid_transaction: "Ce numéro n’est pas valable. Rien n’a été enregistré.",
  invalid_request: "Demande refusée par le site. Rien n’a été enregistré.",
  transaction_used: "Ce numéro de transaction appartient déjà à une autre commande. Rien n’a été enregistré.",
};

/** For a buyer who paid at Hyp but never came back to the site. Nobody checks it but the admin. */
export default function RecordPayment({ order, description, paidWithPayPal }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const [number, setNumber] = useState("");
  const [repeat, setRepeat] = useState("");
  const [sendDocuments, setSendDocuments] = useState(order.customerName !== null && !paidWithPayPal);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const sent = useRef(false);
  const transactionId = number.trim();
  const amount = formatMoney(order.total);

  function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!TRANSACTION.test(transactionId)) {
      setError("Entrez le numéro de transaction de Hyp : 4 à 15 chiffres, sans zéro au début.");
      inputRef.current?.focus();
      return;
    }
    if (repeat.trim() !== transactionId) {
      setError("Les deux numéros sont différents. Recopiez-le depuis Hyp dans les deux cases.");
      repeatRef.current?.focus();
      return;
    }
    setError("");
    setAsking(true);
  }

  async function record() {
    if (sent.current) return; // a second click before the button is disabled
    sent.current = true;
    setBusy(true);
    const { status, data } = await adminRequest<RecordPaymentResult>(
      `orders/${encodeURIComponent(order.id)}/payment`,
      "POST",
      { transactionId, sendDocuments },
    );
    sent.current = false;
    setBusy(false);
    setAsking(false);
    if (status === 503) setError("La base de données est indisponible. Rechargez la page pour voir si le paiement est enregistré.");
    else if (!data || !("ok" in data)) setError("Pas de réponse du serveur. Rechargez la page pour voir si le paiement est enregistré.");
    else if (!data.ok) setError(ERRORS[data.error]);
    else {
      const failed = [data.invoice, data.email].some(needsAttention);
      setDone(
        data.paidTwice
          ? "Paiement enregistré : cette commande a été payée deux fois."
          : failed
          ? "Paiement enregistré, mais un envoi au client n’a pas abouti. Rechargez la page et regardez « Envois au client »."
          : sendDocuments
            ? "Paiement enregistré. La facture et l’e-mail sont partis."
            : "Paiement enregistré, sans facture ni e-mail.",
      );
    }
    router.refresh();
  }

  const form = (
    <>
      {done ? (
        <p role="status" className="mt-3 text-sm">{done}</p>
      ) : (
        <form onSubmit={ask} noValidate className="mt-3">
          <p className="text-sm text-muted">
            {paidWithPayPal
              ? "Si Hyp montre aussi un paiement réussi pour cette commande, enregistrez-le ici : elle sera notée « payée deux fois », avec les deux numéros."
              : "Le site n’a pas reçu la confirmation. Si Hyp montre un paiement réussi pour cette commande, enregistrez-le ici. Pour le rembourser, enregistrez-le d’abord, ou faites-le directement dans Hyp."}
          </p>
          <p className="mt-4 text-sm font-semibold">À retrouver dans Hyp</p>
          <dl className="mt-1 space-y-1 rounded-lg border border-line p-3 text-sm">
            {[
              ["Montant", amount],
              ["Heure, à peu près", formatInstant(order.createdAt)],
              ["Description, à peu près", description],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p id="transaction-help" className="mt-4 text-sm text-muted">
            Le numéro est en haut de la fiche Hyp, à côté de « <bdi lang="he">מספר עסקה</bdi> » : 9 chiffres environ. Ne prenez pas le
            long UID sous « <bdi lang="he">נתוני EMV</bdi> ».
          </p>
          {(
            [
              ["transaction", "Numéro de transaction Hyp", number, setNumber, inputRef],
              ["transaction-repeat", "Le même numéro, une deuxième fois", repeat, setRepeat, repeatRef],
            ] as const
          ).map(([id, label, value, setValue, ref]) => (
            <div key={id} className="mt-4">
              <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
              <input
                ref={ref}
                id={id}
                inputMode="numeric"
                autoComplete="off"
                value={value}
                // Typed twice on purpose: a pasted copy of a wrong number would match.
                onPaste={id === "transaction-repeat" ? (e) => e.preventDefault() : undefined}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError("");
                }}
                aria-invalid={error !== ""}
                aria-describedby={error ? "transaction-help transaction-error" : "transaction-help"}
                className="field mt-1"
              />
            </div>
          ))}
          <p id="transaction-error" role="alert" className="mt-2 text-sm text-danger empty:hidden">{error}</p>
          {paidWithPayPal ? (
            <p className="mt-4 text-sm text-muted">Rien ne sera envoyé au client.</p>
          ) : order.customerName === null ? (
            <p className="mt-4 text-sm text-muted">Sans facture ni e-mail : les coordonnées du client ont été supprimées.</p>
          ) : (
            <label className="mt-4 flex cursor-pointer items-start gap-3 py-1 text-sm">
            <input
              type="checkbox"
              checked={sendDocuments}
              onChange={(e) => setSendDocuments(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-copper"
            />
            <span>
              Créer la facture et envoyer l’e-mail
              <span className="block text-muted">Décochez si vous allez rembourser ce paiement.</span>
            </span>
          </label>
          )}
          <button type="submit" className="btn btn-quiet mt-4" disabled={busy}>Enregistrer le paiement</button>
        </form>
      )}
      {asking && (
        <ConfirmDialog
          title="Enregistrer ce paiement ?"
          confirmLabel="J’ai vérifié, enregistrer"
          busy={busy}
          onConfirm={record}
          onCancel={() => setAsking(false)}
        >
          <p>Commande {order.id}. Le site ne peut pas vérifier à votre place. Dans Hyp, la transaction <strong>{transactionId}</strong> doit :</p>
          <ul className="list-disc space-y-1 ps-5">
            <li>être <strong>réussie</strong> ;</li>
            <li>être de <strong>{amount}</strong> ;</li>
            <li>dater d’environ <strong>{formatInstant(order.createdAt)}</strong> ;</li>
            <li>décrire la même machine et la même livraison : <strong>{description}</strong>, à peu près.</li>
          </ul>
          <p>
            {paidWithPayPal
              ? "La commande sera notée « payée deux fois ». Rien n’est envoyé au client et rien n’est remboursé."
              : sendDocuments
              ? `La facture et l’e-mail de confirmation partent aussitôt${order.customerName ? ` à ${order.customerName}` : ""}.`
              : "Aucune facture ne sera créée et le client ne recevra aucun e-mail."}{" "}
            <strong>Vous ne pourrez pas revenir en arrière ici.</strong>
          </p>
        </ConfirmDialog>
      )}
    </>
  );
  // Rare on an order that PayPal has paid: folded, so that the page stays short.
  return paidWithPayPal ? (
    <details className="panel p-4 sm:p-6">
      <summary className="cursor-pointer font-semibold">Le client a aussi payé par carte ?</summary>
      {form}
    </details>
  ) : (
    <section aria-labelledby="record" className="panel p-4 sm:p-6">
      <h2 id="record" className="font-semibold">Le client a payé ?</h2>
      {form}
    </section>
  );
}
