"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Currency } from "@/config/currencies";
import type { OrderDetail, PaidWith, SecondPaymentOutcome, SettleSecondPaymentResult } from "@/lib/admin/types";
import { adminRequest } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { formatAmount } from "./format";

type Payment = { with: PaidWith; transactionId: string; charged: { currency: Currency; total: number } };

type Props = {
  orderId: string;
  /** In the order they came. */
  payments: [Payment, Payment];
  /** Only a number typed by the owner can be wrong. */
  typed: OrderDetail["typedTransactionId"];
};

const NAME: Record<PaidWith, string> = { hyp: "par carte (Hyp)", paypal: "PayPal" };

const amountOf = ({ charged }: Payment) => formatAmount(charged.total, charged.currency);

const ERRORS: Record<Extract<SettleSecondPaymentResult, { ok: false }>["error"], string> = {
  not_found: "Cette commande n’existe plus. Rien n’a été enregistré.",
  not_paid_twice: "Cette commande a changé entre-temps. Rechargez la page.",
  already_settled: "C’est déjà réglé. Rechargez la page.",
  unknown_transaction: "Cette commande a changé entre-temps. Rechargez la page.",
  payment_is_real: "Ce paiement a été confirmé : son numéro ne peut pas être faux. Rien n’a été enregistré.",
};

/** The money goes back outside the site; here the owner says which payment is gone. */
export default function PaidTwice({ orderId, payments, typed }: Props) {
  const router = useRouter();
  const [choice, setChoice] = useState<{ payment: Payment; outcome: SecondPaymentOutcome } | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef(false);
  // Two card payments are possible: one typed by the owner, then another number from Hyp.
  const places = payments.some((p) => p.with === "paypal") ? "dans PayPal ou dans Hyp" : "dans Hyp";
  const wrong = payments.find((p) => p.with === "hyp" && p.transactionId === typed);
  const kept = choice && payments.find((p) => p !== choice.payment);
  const choices = [
    ...payments.map((payment) => ({
      payment,
      outcome: "given_back" as const,
      label: `J’ai remboursé le paiement ${NAME[payment.with]}`,
      hint: `${amountOf(payment)}, numéro ${payment.transactionId}`,
    })),
    ...(wrong
      ? [{
          payment: wrong,
          outcome: "wrong_number" as const,
          label: `Le numéro ${wrong.transactionId} est faux`,
          hint: "Je l’ai mal recopié, ou il est celui d’une autre vente. Le client n’a payé qu’une fois.",
        }]
      : []),
  ];

  async function save() {
    if (!choice || sent.current) return; // a second click before the button is disabled
    sent.current = true;
    setBusy(true);
    const { status, data } = await adminRequest<SettleSecondPaymentResult>(
      `orders/${encodeURIComponent(orderId)}/second-payment`,
      "POST",
      { transactionId: choice.payment.transactionId, outcome: choice.outcome },
    );
    sent.current = false;
    setBusy(false);
    setAsking(false);
    if (data && "ok" in data) {
      if (!data.ok) setError(ERRORS[data.error]);
    } else if (status === 400 || status === 401 || status === 403) {
      setError("Demande refusée par le site. Rien n’a été enregistré.");
    } else {
      setError("Pas de réponse claire du site. Rechargez la page pour voir si votre réponse est enregistrée.");
    }
    router.refresh();
  }

  return (
    <section aria-labelledby="paid-twice" className="panel mt-6 border-danger p-4 sm:p-6">
      <h2 id="paid-twice" className="font-semibold text-danger">Cette commande a été payée deux fois</h2>
      <ul className="mt-3 list-disc space-y-1 ps-5">
        {payments.map((payment, i) => (
          <li key={i}>
            {i === 0 ? "Premier" : "Deuxième"} paiement {NAME[payment.with]} : {amountOf(payment)}, numéro{" "}
            <strong className="break-words">{payment.transactionId}</strong>
          </li>
        ))}
      </ul>
      <p className="mt-3">
        <strong>Remboursez un seul des deux</strong>, directement {places} : le site ne peut pas le faire à votre place. Ensuite,
        dites-le ici.
      </p>
      <form
        noValidate
        className="mt-5 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (choice) setAsking(true);
          else setError("Choisissez une réponse.");
        }}
      >
        <fieldset aria-describedby={error ? "paid-twice-error" : undefined}>
          <legend className="font-semibold">Qu’avez-vous fait ?</legend>
          <div className="mt-2 space-y-1">
            {choices.map(({ payment, outcome, label, hint }) => (
              <label key={`${outcome} ${payment.transactionId}`} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
                <input
                  type="radio"
                  name="paid-twice"
                  checked={choice?.payment.transactionId === payment.transactionId && choice.outcome === outcome}
                  disabled={busy}
                  onChange={() => {
                    setChoice({ payment, outcome });
                    setError("");
                  }}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-copper"
                />
                <span className="min-w-0">
                  {label}
                  <span className="block break-words text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p id="paid-twice-error" role="alert" className="mt-2 text-sm text-danger empty:hidden">{error}</p>
        <button type="submit" className="btn btn-quiet mt-3" disabled={busy}>Enregistrer</button>
      </form>
      {asking && choice && kept && (
        <ConfirmDialog
          title={choice.outcome === "given_back" ? "Ce paiement est remboursé ?" : "Ce numéro est faux ?"}
          confirmLabel={choice.outcome === "given_back" ? "Oui, je l’ai remboursé" : "Oui, retirer ce numéro"}
          busy={busy}
          onConfirm={save}
          onCancel={() => setAsking(false)}
        >
          <p>
            Paiement {NAME[choice.payment.with]}, {amountOf(choice.payment)}, numéro <strong className="break-words">{choice.payment.transactionId}</strong>.{" "}
            {choice.outcome === "given_back"
              ? "Cette page n’envoie pas d’argent : le remboursement doit déjà être fait."
              : "Il sera retiré de cette commande et pourra servir pour une autre."}
          </p>
          <p>
            Il restera le paiement {NAME[kept.with]}, {amountOf(kept)}, numéro <strong className="break-words">{kept.transactionId}</strong>. La commande
            reste payée et compte dans les revenus.
          </p>
          <p><strong>Vous ne pourrez pas revenir en arrière.</strong></p>
        </ConfirmDialog>
      )}
    </section>
  );
}

/** Once settled, one line is enough. */
export function PaidTwiceSettled({ second }: { second: NonNullable<OrderDetail["secondPayment"]> }) {
  const number = <strong className="break-words">{second.transactionId}</strong>;
  return (
    <p className="panel mt-6 p-4 text-sm sm:px-6">
      {second.outcome === "wrong_number" ? (
        <>Le numéro {number}, enregistré par erreur, a été retiré de cette commande.</>
      ) : (
        <>Payée deux fois, réglé : le paiement {NAME[second.with]}, numéro {number}, a été remboursé à la main.</>
      )}
    </p>
  );
}
