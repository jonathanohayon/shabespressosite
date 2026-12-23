import { useTranslations } from "next-intl";

const STEPS = [
  { id: "cart", label: "stepCart" },
  { id: "details", label: "stepDetails" },
  { id: "pay", label: "stepPay" },
] as const;

/** Where the buyer is. The delivery choice is part of the details. */
export default function CheckoutSteps({ current }: { current: "details" | "pay" }) {
  const t = useTranslations("Payment");
  const index = STEPS.findIndex((s) => s.id === current);

  return (
    <ol className="mt-6 flex max-w-xl items-center gap-1.5 text-[0.8125rem] sm:gap-3 sm:text-sm">
      {STEPS.map(({ id, label }, i) => (
        <li
          key={id}
          aria-current={i === index ? "step" : undefined}
          className={`flex items-center gap-1.5 sm:gap-3 ${i > 0 ? "flex-1" : ""} ${i === index ? "font-semibold text-ink" : "text-muted"}`}
        >
          {i > 0 && <span aria-hidden="true" className="h-px min-w-1.5 flex-1 bg-line" />}
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full border ${
              i < index ? "border-ink bg-ink text-paper" : i === index ? "border-copper bg-copper text-white" : "border-muted"
            }`}
          >
            {i < index ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <path d="m5 13 4 4L19 7" />
              </svg>
            ) : (
              i + 1
            )}
          </span>
          {/* On the narrowest phones a finished step keeps its tick only. */}
          <span className={`whitespace-nowrap ${i < index ? "max-[360px]:sr-only" : ""}`}>{t(label)}</span>
          {i < index && <span className="sr-only">({t("stepDone")})</span>}
        </li>
      ))}
    </ol>
  );
}
