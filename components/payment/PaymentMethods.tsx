import { useTranslations } from "next-intl";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { PAYMENT_METHODS } from "@/config/payment-methods";
import { GOOGLE_PAY_PATH } from "./marks";

type Props = {
  /** Also names Hyp, for the payment step. */
  secured?: boolean;
  className?: string;
};

/** Quiet row of the accepted payment methods. */
export default function PaymentMethods({ secured, className = "" }: Props) {
  const t = useTranslations("Payment");
  if (!ONLINE_PAYMENT_OPEN || PAYMENT_METHODS.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-muted ${className}`}>
      <p className={secured ? "text-sm" : "sr-only"}>{t(secured ? "securedBy" : "methods")}</p>
      <ul aria-label={t("methods")} className="flex flex-wrap items-center gap-4">
        {PAYMENT_METHODS.map((id) => (
          <li key={id} className="flex items-center gap-2 text-sm">
            {id === "card" ? (
              <>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <rect x="2.5" y="5" width="19" height="14" rx="2" />
                  <path d="M2.5 9.5h19M6 15h4" />
                </svg>
                {t("card")}
              </>
            ) : (
              <svg role="img" aria-label="Google Pay" viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9">
                <path d={GOOGLE_PAY_PATH} />
              </svg>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
