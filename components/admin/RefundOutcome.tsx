"use client";

import { useRef, useState } from "react";
import type { PaidWith, RefundSeen, ResolveRefundResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { PROVIDER } from "./refund-text";

type Props = {
  orderId: string;
  /** Formatted. */
  amount: string;
  transactionId: string | null;
  paidWith: PaidWith;
  onDone: (seen: RefundSeen) => void;
  /** Another tab may have answered: the page must be read again. */
  onStale: () => void;
};

const HYP_CHOICES: [RefundSeen, string, string][] = [
  ["cancelled", "Le paiement est annulé", "Le paiement lui-même porte le statut 998. Il peut n’y avoir aucune ligne de crédit."],
  ["refunded", "Un remboursement a été fait", "Une nouvelle ligne de crédit, du même montant."],
  ["nothing", "Rien ne s’est passé", "Le paiement n’a pas le statut 998, et aucune ligne de crédit n’est apparue."],
];

const PAYPAL_CHOICES: [RefundSeen, string, string][] = [
  ["refunded", "Le paiement est remboursé", "PayPal l’affiche comme remboursé, du même montant."],
  ["nothing", "Rien ne s’est passé", "PayPal n’affiche aucun remboursement, ni terminé ni en attente."],
];

export const ONLY_CANCEL =
  "Si vous réessayez, le site peut seulement annuler le paiement. Si Hyp ne le permet plus, faites le remboursement dans Hyp, puis notez-le ici.";

/** After an unclear refund, only the owner can say how it ended. This calls neither Hyp nor PayPal. */
export default function RefundOutcome({ orderId, amount, transactionId, paidWith, onDone, onStale }: Props) {
  const place = PROVIDER[paidWith];
  const isHyp = paidWith === "hyp";
  const [seen, setSeen] = useState<RefundSeen | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef(false);

  async function save(choice: RefundSeen) {
    if (sent.current) return; // a second click before the button is disabled
    sent.current = true;
    setBusy(true);
    setError("");
    const { status, data } = await adminRequest<ResolveRefundResult>(
      `orders/${encodeURIComponent(orderId)}/refund/outcome`,
      "POST",
      { saw: choice },
    );
    sent.current = false;
    setBusy(false);
    setAsking(false);
    if (data && "ok" in data && data.ok) return onDone(choice);
    if (data && "ok" in data) {
      setError("Cette commande a changé entre-temps. Rechargez la page.");
      return onStale();
    }
    setError(
      status === 400 || status === 401 || status === 403
        ? "Demande refusée par le site. Rien n’a été enregistré."
        : "Pas de réponse claire du site. Rechargez la page pour voir si votre réponse est enregistrée.",
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!seen) return setError(`Choisissez ce que vous avez vu dans ${place}.`);
    setError("");
    if (seen === "nothing") setAsking(true);
    else save(seen);
  }

  return (
    <form onSubmit={submit} noValidate className="mt-5 border-t border-line pt-4">
      <fieldset aria-describedby={error ? "outcome-error" : undefined}>
        <legend className="font-semibold">Qu’avez-vous vu dans {place} ?</legend>
        <p className="mt-1 text-sm text-muted">
          {!isHyp && "Le site vérifie toutes les heures. Si rien n’a changé, regardez dans PayPal. "}
          Regardez d’abord le paiement lui-même{transactionId && ` : transaction ${transactionId}, ${amount}`}.
        </p>
        <div className="mt-2 space-y-1">
          {(isHyp ? HYP_CHOICES : PAYPAL_CHOICES).map(([value, label, hint]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
              <input
                type="radio"
                name="outcome"
                value={value}
                checked={seen === value}
                disabled={busy}
                onChange={() => {
                  setSeen(value);
                  setError("");
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-copper"
              />
              <span>
                {label}
                <span className="block text-muted">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p id="outcome-error" role="alert" className="mt-2 text-sm text-danger empty:hidden">{error}</p>
      <button type="submit" className="btn btn-quiet mt-3" disabled={busy}>{busy ? "En cours…" : "Enregistrer"}</button>
      {asking && (
        <ConfirmDialog
          title={`Rien ne s’est passé dans ${place} ?`}
          confirmLabel="J’ai vérifié, rien n’a bougé"
          busy={busy}
          onConfirm={() => save("nothing")}
          onCancel={() => setAsking(false)}
        >
          <p>
            Le bouton « Rembourser » va revenir. Si le remboursement était quand même passé, <strong>le client recevrait {amount} deux fois</strong>.
          </p>
          <p>
            Dans {place}, le paiement <strong className="break-words">{transactionId ?? "de cette commande"}</strong>{" "}
            {isHyp
              ? `ne doit pas porter le statut 998, et aucune ligne de crédit de ${amount} ne doit apparaître.`
              : "ne doit afficher aucun remboursement, ni terminé ni en attente."}
          </p>
          {isHyp && <p>{ONLY_CANCEL}</p>}
        </ConfirmDialog>
      )}
    </form>
  );
}
