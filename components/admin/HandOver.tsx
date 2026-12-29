"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HandoverRequest, HandoverResult, OrderDetail } from "@/lib/admin/types";
import { adminRequest } from "./api";
import { formatInstant } from "./format";
import { DeliveryBadge } from "./order-badges";
import RetryButton from "./RetryButton";

type Props = {
  order: Pick<OrderDetail, "id" | "method" | "handedAt" | "tracking" | "notice">;
  /** Cancelled or refunded since: only shown. */
  closed: boolean;
  email: string | null;
};

/** One click when the parcel leaves, or waits at the pickup point: the buyer gets an e-mail. */
export default function HandOver({ order: { id, method, handedAt, tracking, notice }, closed, email }: Props) {
  const router = useRouter();
  const [number, setNumber] = useState("");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pickup = method === "pickup";

  async function send(request: HandoverRequest) {
    setBusy(true);
    setMessage("");
    const { status, data } = await adminRequest<HandoverResult>(`orders/${encodeURIComponent(id)}/handover`, "POST", request);
    setBusy(false);
    if (status === 503) setMessage("La base de données est indisponible. Rien n’a changé.");
    else if (!data || !("ok" in data)) setMessage("Pas de réponse du serveur. Rechargez la page avant de recommencer.");
    else if (!data.ok) setMessage(data.error === "in_progress" ? "L’e-mail est en train de partir. Réessayez dans une minute." : "Ce changement n’est plus possible. Rechargez la page.");
    router.refresh();
  }

  return (
    <section aria-labelledby="handover" className="panel p-4 sm:p-6">
      <h2 id="handover" className="font-semibold">{pickup ? "Retrait" : "Expédition"}</h2>
      {handedAt ? (
        <>
          <p className="mt-3">{pickup ? "Prête" : "Expédiée"} le {formatInstant(handedAt)}</p>
          {tracking && (
            <p className="mt-1 break-words text-sm text-muted">
              Suivi :{" "}
              {/^https:\/\//i.test(tracking) ? (
                <a href={tracking} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{tracking}</a>
              ) : (
                tracking
              )}
            </p>
          )}
          <p className="mt-3 mb-2 flex justify-between gap-4">
            <span>E-mail au client</span>
            <DeliveryBadge what="notice" status={notice} />
          </p>
          {!closed && <RetryButton orderId={id} what="notice" status={notice} />}
          <button type="button" className="mt-2 inline-flex min-h-11 cursor-pointer items-center text-sm text-muted underline underline-offset-4 hover:text-ink" disabled={busy} onClick={() => send({ done: false })}>
            {busy ? "En cours…" : "Annuler, elle est encore à préparer"}
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send({ done: true, tracking: number.trim() || null, notify });
          }}
        >
          {!pickup && (
            <>
              <label htmlFor="tracking" className="mt-3 block text-sm font-semibold">Numéro ou lien de suivi (facultatif)</label>
              <input id="tracking" className="field mt-1" value={number} maxLength={300} autoComplete="off" onChange={(e) => setNumber(e.target.value)} />
            </>
          )}
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="size-5 shrink-0 accent-copper" />
            <span className="min-w-0 break-words">Prévenir le client par e-mail{email && ` (${email})`}</span>
          </label>
          <button type="submit" className="btn btn-main mt-3 w-full" disabled={busy}>
            {busy ? "En cours…" : pickup ? "Prête à être retirée" : "Marquer comme expédiée"}
          </button>
        </form>
      )}
      <p role="status" className="mt-2 text-sm text-danger empty:hidden">{message}</p>
    </section>
  );
}
