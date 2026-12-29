import { useTranslations } from "next-intl";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { PAYMENT_METHODS } from "@/config/payment-methods";
import ApplePayItem from "./ApplePayItem";
import PaymentLogo from "./PaymentLogo";
import PayPalItem from "./PayPalItem";

/** Row of the payment methods that work today. */
export default function PaymentMethods({ className = "" }: { className?: string }) {
  const t = useTranslations("Payment");
  if (!ONLINE_PAYMENT_OPEN || PAYMENT_METHODS.length === 0) return null;

  return (
    <div className={className}>
      <ul aria-label={t("methods")} className="flex flex-wrap items-center gap-2">
        {PAYMENT_METHODS.flatMap((id) =>
          id === "applepay" ? [<ApplePayItem key={id} />]
          : (id === "card" ? (["visa", "mastercard"] as const) : [id]).map((logo) => <li key={logo}><PaymentLogo id={logo} /></li>),
        )}
        <PayPalItem />
      </ul>
    </div>
  );
}
