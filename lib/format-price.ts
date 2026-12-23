import { currencySymbol, type Currency } from "@/config/currencies";
import type { Locale } from "@/config/locales";

/** A price for a buyer: "₪1,920", "$75" and "€174", except euros in French: "174 €", with a no-break space. */
export const formatPrice = (amount: number, currency: Currency, locale: Locale): string =>
  currency === "EUR" && locale === "fr"
    ? `${amount.toLocaleString("fr-FR")}\u00a0€`
    : `${currencySymbol(currency)}${amount.toLocaleString("en-US")}`;
