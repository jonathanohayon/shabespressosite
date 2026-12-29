"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DeliveryStatus, RetryRequest, RetryResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { needsAttention } from "./labels";

type Props = { orderId: string; what: RetryRequest["what"]; status: DeliveryStatus; /** Hyp issued it with the payment: it is only looked for again. */ byHyp?: boolean };

/** Sends again what failed. After an unknown result the admin first checks that nothing went out. */
export default function RetryButton({ orderId, what, status, byHyp = false }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const thing = what === "invoice" ? "la facture" : "l’e-mail";

  async function send(confirmedNotSent?: true) {
    setBusy(true);
    setMessage("");
    const { data } = await adminRequest<RetryResult>(`orders/${encodeURIComponent(orderId)}/retry`, "POST", { what, confirmedNotSent });
    setBusy(false);
    setAsking(false);
    if (data && "ok" in data && !data.ok && data.error === "confirmation_required") {
      setAsking(true);
      return;
    }
    if (!data || !("ok" in data)) setMessage("Pas de réponse du serveur. Rechargez la page avant de recommencer.");
    else if (!data.ok) setMessage("Ce renvoi n’est plus possible. Rechargez la page.");
    else if (data.status === "sent") setMessage(byHyp ? "Document trouvé dans Hyp." : "Envoi réussi.");
    else if (byHyp) setMessage("Hyp ne montre pas de document pour ce paiement. S’il n’y en a pas non plus dans votre espace Hyp, créez-le à la main.");
    else setMessage("L’envoi n’a pas abouti.");
    router.refresh();
  }

  return (
    <div>
      {needsAttention(status) && (
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => (byHyp ? send(true) : status === "unknown" ? setAsking(true) : send())}>
          {byHyp ? (busy ? "Recherche…" : "Chercher à nouveau dans Hyp") : busy ? "Envoi…" : `Renvoyer ${thing}`}
        </button>
      )}
      <p role="status" className="mt-2 text-sm text-muted empty:hidden">{message}</p>
      {asking && (
        <ConfirmDialog
          title={`Renvoyer ${thing} de la commande ${orderId} ?`}
          confirmLabel={what === "invoice" ? "Aucune facture trouvée, renvoyer" : "Renvoyer l’e-mail"}
          busy={busy}
          onConfirm={() => send(true)}
          onCancel={() => setAsking(false)}
        >
          {what === "invoice" ? (
            <p>
              Yeshinvoice n’a pas répondu : la facture existe peut-être déjà. Cherchez la commande <strong>{orderId}</strong> dans
              Yeshinvoice et ne renvoyez que si aucune facture n’y figure. Sinon, le client en recevrait deux.
            </p>
          ) : (
            <p>
              Le client a peut-être déjà reçu l’e-mail de la commande <strong>{orderId}</strong>. Il pourrait le recevoir une deuxième fois.
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
