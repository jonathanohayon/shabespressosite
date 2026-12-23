/** Which money a buyer may pay in with PayPal, by delivery country. Safe in the browser. */

export type ForeignCurrency = "USD" | "EUR";
export type Currency = "ILS" | ForeignCurrency;

export const FOREIGN_CURRENCIES: readonly ForeignCurrency[] = ["USD", "EUR"];

const SYMBOLS: Record<Currency, string> = { ILS: "₪", USD: "$", EUR: "€" };
export const currencySymbol = (currency: Currency): string => SYMBOLS[currency];

/** Where the euro is the everyday money, in or out of the European Union. */
const EURO_COUNTRIES = new Set([
  "AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
  "AD", "MC", "ME", "SM", "VA", "XK",
  // French territories that have a country code of their own. Those of the Pacific use another money.
  "BL", "GF", "GP", "MF", "MQ", "PM", "RE", "TF", "YT",
]);

/** `country`: ISO code of the delivery. The shop may still have no price in that money: see `rates` in the catalogue. */
export const currencyOf = (country: string): Currency =>
  country === "US" ? "USD" : EURO_COUNTRIES.has(country) ? "EUR" : "ILS";
