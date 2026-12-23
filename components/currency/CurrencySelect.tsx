"use client";

import { useTranslations } from "next-intl";
import { currencySymbol } from "@/config/currencies";
import { useCurrency } from "@/context/CurrencyContext";
import { chooseCurrency } from "@/lib/currency-choice";

/** In the header. Nothing while the shop can only show shekels. */
export function CurrencySelect({ className = "" }: { className?: string }) {
  const t = useTranslations("Nav");
  const { currency, available } = useCurrency();
  if (available.length < 2) return null;
  return (
    <span className={`shop-price relative items-center ${className}`}>
      {/* The system font: see Price. */}
      <select
        aria-label={t("currency")}
        value={currency}
        onChange={(e) => chooseCurrency(available.find((c) => c === e.target.value) ?? currency)}
        className="h-11 w-11 cursor-pointer appearance-none bg-transparent ps-2 pe-5 font-[system-ui] text-sm font-semibold text-ink transition-colors hover:text-copper"
      >
        {available.map((c) => (
          <option key={c} value={c} aria-label={t(`currencies.${c}`)}>
            {currencySymbol(c)}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="pointer-events-none absolute end-1.5 text-muted">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </span>
  );
}

/** In the phone menu, like the languages above it. */
export function CurrencyButtons() {
  const t = useTranslations("Nav");
  const { currency, available } = useCurrency();
  if (available.length < 2) return null;
  return (
    <div role="group" aria-label={t("currency")} className="flex gap-2 pt-2">
      {available.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={c === currency}
          onClick={() => chooseCurrency(c)}
          className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line text-muted aria-pressed:border-ink aria-pressed:font-semibold aria-pressed:text-ink"
        >
          <span aria-hidden="true" className="font-[system-ui]">{currencySymbol(c)}</span>
          {t(`currencies.${c}`)}
        </button>
      ))}
    </div>
  );
}
