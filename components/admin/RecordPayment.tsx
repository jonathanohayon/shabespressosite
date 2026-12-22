"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { OrderSummary, RecordPaymentResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { formatMoney } from "./format";
import { needsAttention } from "./labels";

type Props = { order: Pick<OrderSummary, "id" | "total" | "customerName"> };

const ERRORS: Record<Extract<RecordPaymentResult, { ok: false }>["error"], string> = {
  not_found: "Cette commande n’existe plus. Rien n’a été enregistré.",
  already_paid: "Cette commande est déjà payée. Rechargez la page.",
  invalid_transaction: "Ce numéro n’est pas valable : il ne contient que des chiffres.",
  transaction_used: "Ce numéro de transaction appartient déjà à une autre commande. Rien n’a été enregistré.",
  customer_deleted: "Les coordonnées du client ont été supprimées. Rien n’a été enregistré.",
};

/** For a buyer who paid at Hyp but never came back to the site. Nobody checks it but the admin. */
export default function RecordPayment({ order }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [number, setNumber] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const transactionId = number.trim();
  const amount = formatMoney(order.total);

  function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d+$/.test(transactionId)) {
      setError("Entrez le numéro de transaction de Hyp, en chiffres.");
      inputRef.current?.focus();
      return;
    }
    setError("");
    setAsking(true);
  }

  async function record() {
    setBusy(true);
    const { status, data } = await adminRequest<RecordPaymentResult>(
      `orders/${encodeURIComponent(order.id)}/payment`,
      "POST",
      { transactionId },
    );
    setBusy(false);
    setAsking(false);
    if (status === 503) setError("La base de données est indisponible. Rechargez la page pour voir si le paiement est enregistré.");
    else if (!data || !("ok" in data)) setError("Pas de réponse du serveur. Rechargez la page pour voir si le paiement est enregistré.");
    else if (!data.ok) setError(ERRORS[data.error]);
    else {
      const failed = [data.invoice, data.email].some(needsAttention);
      setDone(
        failed
          ? "Paiement enregistré, mais un envoi au client n’a pas abouti. Rechargez la page et regardez « Envois au client »."
          : "Paiement enregistré.",
      );
    }
    router.refresh();
  }

  return (
    <section aria-labelledby="record" className="panel p-4 sm:p-6">
      <h2 id="record" className="font-semibold">Le client a payé ?</h2>
      {done ? (
        <p role="status" className="mt-3 text-sm">{done}</p>
      ) : (
        <form onSubmit={ask} noValidate className="mt-3">
          <p className="text-sm text-muted">
            Le site n’a pas reçu la confirmation. Si Hyp montre un paiement réussi pour cette commande, enregistrez-le ici : la
            facture et l’e-mail partent aussitôt au client.
          </p>
          <label htmlFor="transaction" className="mt-4 block text-sm font-semibold">Numéro de transaction Hyp</label>
          <input
            ref={inputRef}
            id="transaction"
            inputMode="numeric"
            autoComplete="off"
            value={number}
            onChange={(e) => {
              setNumber(e.target.value);
              setError("");
            }}
            aria-invalid={error !== ""}
            aria-describedby={error ? "transaction-error" : undefined}
            className="field mt-1 w-full"
          />
          <p id="transaction-error" role="alert" className="mt-2 text-sm text-danger empty:hidden">{error}</p>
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
          <p>Le site ne peut pas vérifier à votre place. Dans Hyp, la transaction {transactionId} doit :</p>
          <ul className="list-disc space-y-1 ps-5">
            <li>être <strong>réussie</strong> ;</li>
            <li>être de <strong>{amount}</strong> ;</li>
            <li>porter le numéro de commande <strong>{order.id}</strong>.</li>
          </ul>
          <p>
            La facture et l’e-mail de confirmation partent aussitôt{order.customerName && ` à ${order.customerName}`}.{" "}
            <strong>Vous ne pourrez pas revenir en arrière ici.</strong>
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
