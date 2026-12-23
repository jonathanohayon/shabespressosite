import { useTranslations } from "next-intl";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { PAYMENT_METHODS, type PaymentMethodId } from "@/config/payment-methods";
import ApplePayItem from "./ApplePayItem";
import { GOOGLE_PAY_PATH } from "./marks";
import PayPalItem from "./PayPalItem";

/** The card has a drawing of its own; bit is a word until its owner's mark is here. */
const MARKS: Record<Exclude<PaymentMethodId, "card" | "bit" | "applepay">, { name: string; path: string; className: string }> = {
  googlepay: { name: "Google Pay", path: GOOGLE_PAY_PATH, className: "h-9 w-9" },
};

const ITEM = "flex items-center gap-2 text-sm";

type Props = {
  /** Names Hyp, for its part of the payment step: PayPal has its own there. */
  secured?: boolean;
  /** On the night background. */
  onDark?: boolean;
  className?: string;
};

/** Quiet row of the accepted payment methods. */
export default function PaymentMethods({ secured, onDark, className = "" }: Props) {
  const t = useTranslations("Payment");
  if (!ONLINE_PAYMENT_OPEN || PAYMENT_METHODS.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${onDark ? "text-line" : "text-muted"} ${className}`}>
      <p className={secured ? "text-sm" : "sr-only"}>{t(secured ? "securedBy" : "methods")}</p>
      <ul aria-label={t("methods")} className="flex flex-wrap items-center gap-4">
        {PAYMENT_METHODS.map((id) => id === "applepay" ? <ApplePayItem key={id} className={ITEM} /> : (
          <li key={id} className={ITEM}>
            {id === "card" ? (
              <>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <rect x="2.5" y="5" width="19" height="14" rx="2" />
                  <path d="M2.5 9.5h19M6 15h4" />
                </svg>
                {t("card")}
              </>
            ) : id === "bit" ? (
              "bit"
            ) : (
              <svg role="img" aria-label={MARKS[id].name} viewBox="0 0 24 24" fill="currentColor" className={MARKS[id].className}>
                <path d={MARKS[id].path} />
              </svg>
            )}
          </li>
        ))}
        {!secured && <PayPalItem className={ITEM} />}
      </ul>
    </div>
  );
}
