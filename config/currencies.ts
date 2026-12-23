/** The money prices are shown in, and what a buyer may pay in with PayPal. Safe in the browser. */

import type { Locale } from "@/config/locales";

export type ForeignCurrency = "USD" | "EUR";
export type Currency = "ILS" | ForeignCurrency;

export const FOREIGN_CURRENCIES: readonly ForeignCurrency[] = ["USD", "EUR"];

/** In the order of the selector. */
export const CURRENCIES: readonly Currency[] = ["ILS", "EUR", "USD"];

/** Until the buyer chooses. */
export const DEFAULT_CURRENCY: Record<Locale, Currency> = { fr: "EUR", en: "USD", he: "ILS" };

const SYMBOLS: Record<Currency, string> = { ILS: "₪", USD: "$", EUR: "€" };
export const currencySymbol = (currency: Currency): string => SYMBOLS[currency];

/**
 * false = always charged in shekels, whatever money the prices are shown in. `country`: ISO code of
 * the delivery; a pickup is in Israel. The accountant's yes covers sales abroad only.
 */
export const payableAbroad = (country: string): boolean => country !== "" && country !== "IL";
