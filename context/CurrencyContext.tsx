"use client";

import { useLocale } from "next-intl";
import { createContext, useContext, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { CURRENCIES, DEFAULT_CURRENCY, type Currency } from "@/config/currencies";
import { pickLocale } from "@/config/locales";
import { useCatalog } from "@/context/CatalogContext";
import { chosenCurrency, onCurrencyChange } from "@/lib/currency-choice";
import type { ExchangeRate } from "@/lib/exchange-rate";

type Shown = {
  /** What prices are shown in. Shekels when the shop has no rate to trust for the buyer's currency. */
  currency: Currency;
  /** null = shekels: nothing to convert. */
  rate: Pick<ExchangeRate, "tenThousandths"> | null;
  /** What the buyer can choose from. */
  available: Currency[];
};

const CurrencyContext = createContext<Shown | null>(null);

const never = () => () => {};

/** Inside CatalogProvider. The buyer's choice wins over the language. */
export function CurrencyProvider({ children }: { children: ReactNode }) {
  const locale = pickLocale(useLocale());
  const { displayRates } = useCatalog();
  const chosen = useSyncExternalStore(onCurrencyChange, chosenCurrency, () => null);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);

  // The choice is known in the same render as `inBrowser`: prices held by HOLD_PRICES_SCRIPT are right now.
  useLayoutEffect(() => {
    if (inBrowser) document.documentElement.removeAttribute("data-prices");
  }, [inBrowser]);

  const value = useMemo<Shown>(() => {
    const rateOf = (currency: Currency) => (currency === "ILS" ? null : (displayRates?.[currency] ?? null));
    const wanted = chosen ?? DEFAULT_CURRENCY[locale];
    const rate = rateOf(wanted);
    return {
      currency: rate ? wanted : "ILS",
      rate,
      available: CURRENCIES.filter((currency) => currency === "ILS" || rateOf(currency)),
    };
  }, [chosen, displayRates, locale]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): Shown {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error("useCurrency must be used inside CurrencyProvider");
  return value;
}
