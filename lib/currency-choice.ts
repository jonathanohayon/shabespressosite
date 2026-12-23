/** The currency a buyer chose to see prices in. Kept in the browser, never sent. */

import { CURRENCIES, DEFAULT_CURRENCY, type Currency } from "@/config/currencies";

export const CURRENCY_KEY = "shabespresso-currency-v1";

const listeners = new Set<() => void>();
/** For a browser that blocks storage: the choice then lasts until the page is left. */
let unsaved: Currency | null = null;

/** null = never chosen: the currency follows the language. */
export function chosenCurrency(): Currency | null {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(CURRENCY_KEY);
  } catch {
    // Storage blocked.
  }
  return CURRENCIES.find((currency) => currency === saved) ?? unsaved;
}

export function chooseCurrency(currency: Currency): void {
  unsaved = currency;
  try {
    window.localStorage.setItem(CURRENCY_KEY, currency);
  } catch {
    // Storage blocked.
  }
  listeners.forEach((listener) => listener());
}

/** Also hears a choice made in another tab. */
export function onCurrencyChange(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * Runs before the first paint. The page comes with prices in the currency of its
 * language: for a buyer who chose another one, they stay hidden (globals.css) until
 * CurrencyProvider has the right ones.
 */
export const HOLD_PRICES_SCRIPT = `try{var c=localStorage.getItem(${JSON.stringify(CURRENCY_KEY)}),h=document.documentElement;if(c&&c!==${JSON.stringify(DEFAULT_CURRENCY)}[h.lang])h.setAttribute("data-prices","wait")}catch(e){}`;
