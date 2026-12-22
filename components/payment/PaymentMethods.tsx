import { useTranslations } from "next-intl";
import { PAYMENT_METHODS } from "@/config/payment-methods";
import { PAYMENT_MARKS } from "./marks";

type Props = {
  /** Also names Hyp, for the payment step. */
  secured?: boolean;
  className?: string;
};

/** Quiet row of the accepted payment methods. */
export default function PaymentMethods({ secured, className = "" }: Props) {
  const t = useTranslations("Payment");
  if (PAYMENT_METHODS.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-muted ${className}`}>
      <p className={secured ? "text-sm" : "sr-only"}>{t(secured ? "securedBy" : "methods")}</p>
      <ul aria-label={t("methods")} className="flex flex-wrap items-center gap-4">
        {PAYMENT_METHODS.map((id) => (
          <li key={id}>
            <svg role="img" aria-label={PAYMENT_MARKS[id].name} viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9">
              <path d={PAYMENT_MARKS[id].path} />
            </svg>
          </li>
        ))}
      </ul>
    </div>
  );
}
