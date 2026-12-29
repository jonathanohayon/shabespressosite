import { useTranslations } from "next-intl";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { PAYMENT_METHODS } from "@/config/payment-methods";
import PaymentLogo from "./PaymentLogo";
import PayPalItem from "./PayPalItem";

/** Row of the payment methods. One that is not open yet is greyed out. */
export default function PaymentMethods({ className = "" }: { className?: string }) {
  const t = useTranslations("Payment");
  if (!ONLINE_PAYMENT_OPEN || PAYMENT_METHODS.length === 0) return null;

  const bit = PAYMENT_METHODS.includes("bit");
  return (
    <div className={className}>
      <ul aria-label={t("methods")} className="flex flex-wrap items-center gap-2">
        {(["visa", "mastercard", "googlepay", "applepay"] as const).map((id) => (
          <li key={id}><PaymentLogo id={id} /></li>
        ))}
        <PayPalItem />
        <li title={bit ? undefined : t("soon")} className={bit ? "" : "opacity-50 grayscale"}>
          <PaymentLogo id="bit" />
          {!bit && <span className="sr-only">({t("soon")})</span>}
        </li>
      </ul>
    </div>
  );
}
