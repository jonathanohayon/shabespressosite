import type { OrderDetail, PaidWith } from "@/lib/admin/types";

const PLACE: Record<PaidWith, string> = { hyp: "par carte, dans Hyp", paypal: "avec PayPal" };

type Props = {
  first: { with: PaidWith | null; transactionId: string | null };
  second: NonNullable<OrderDetail["secondPayment"]>;
};

/** Which payment to give back is the owner's choice, and it is done outside the site. */
export default function PaidTwice({ first, second }: Props) {
  const payments = [{ with: first.with ?? "hyp", transactionId: first.transactionId }, second];
  return (
    <section aria-labelledby="paid-twice" className="panel mt-6 border-danger p-4 sm:p-6">
      <h2 id="paid-twice" className="font-semibold text-danger">Cette commande a été payée deux fois</h2>
      <ul className="mt-3 list-disc space-y-1 ps-5">
        {payments.map((payment, i) => (
          <li key={payment.with}>
            {i === 0 ? "Premier" : "Deuxième"} paiement {PLACE[payment.with]} : numéro{" "}
            <strong className="break-all">{payment.transactionId ?? "inconnu"}</strong>
          </li>
        ))}
      </ul>
      <p className="mt-3">
        <strong>Remboursez un seul des deux</strong>, directement dans PayPal ou dans Hyp : le site ne peut pas le faire à votre place.
        L’autre paiement reste celui de la commande.
      </p>
    </section>
  );
}
