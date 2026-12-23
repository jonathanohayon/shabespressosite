"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CancelResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";

type Props = {
  orderId: string;
  cancelled: boolean;
  /** Where the money goes back, since this never does it: "utilisez…", "suivez…". null = the order was free. */
  refund: string | null;
};

/** Marks a paid order as cancelled, or undoes it. It never moves any money. */
export default function CancelOrder({ orderId, cancelled, refund }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function mark(next: boolean) {
    setBusy(true);
    setMessage("");
    const { status, data } = await adminRequest<CancelResult>(`orders/${encodeURIComponent(orderId)}/cancel`, "POST", {
      cancelled: next,
    });
    setBusy(false);
    setAsking(false);
    if (status === 503) setMessage("La base de données est indisponible. Rien n’a changé.");
    else if (!data || !("ok" in data)) setMessage("Pas de réponse du serveur. Rechargez la page avant de recommencer.");
    else if (!data.ok) setMessage("Ce changement n’est plus possible. Rechargez la page.");
    router.refresh();
  }

  return (
    <section aria-labelledby="cancel" className="panel p-4 sm:p-6">
      <h2 id="cancel" className="font-semibold">Annulation</h2>
      <p className="mt-3 text-sm text-muted">
        {cancelled
          ? `Cette commande ne compte plus dans les revenus et l’acheteur ne reçoit plus d’e-mail à son sujet.${refund ? ` Cette marque ne rembourse pas : ${refund}.` : ""}`
          : `Sort la commande des revenus et arrête les e-mails à l’acheteur.${refund ? ` Ce bouton ne rend pas d’argent : pour cela, ${refund}.` : ""}`}
      </p>
      <button
        type="button"
        className="btn btn-quiet mt-4"
        disabled={busy}
        onClick={() => (cancelled ? mark(false) : setAsking(true))}
      >
        {cancelled ? (busy ? "En cours…" : "Rétablir la commande") : "Marquer comme annulée"}
      </button>
      <p role="status" className="mt-2 text-sm text-danger empty:hidden">{message}</p>
      {asking && (
        <ConfirmDialog
          title="Marquer cette commande comme annulée ?"
          confirmLabel="Marquer comme annulée"
          cancelLabel="Ne rien changer"
          busy={busy}
          onConfirm={() => mark(true)}
          onCancel={() => setAsking(false)}
        >
          {refund && (
            <p>
              <strong>L’acheteur n’est pas remboursé</strong> : pour rendre l’argent, {refund}.
            </p>
          )}
          <p>
            La commande <strong>{orderId}</strong> sort des revenus et l’acheteur ne recevra plus d’e-mail à son sujet. Vous
            pourrez revenir en arrière.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
