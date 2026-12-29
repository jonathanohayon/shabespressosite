import type { Currency } from "@/config/currencies";
import type { ForeignAmounts } from "@/lib/exchange-rate";

/** What the order costs, line by line, in one currency. */
export type OrderLines = Pick<ForeignAmounts, "unitPrices" | "shippingCost" | "customs" | "subtotal" | "total"> & {
  currency: Currency;
  /** What a promo code takes off, already out of `total`. */
  discount?: number;
};

/** What the buyer said yes to. `lines`: null when the server gave a total the page cannot detail. */
export type Agreed<C extends Currency = Currency> = { currency: C; total: number; lines: OrderLines | null };

/** The lines that make up this total, or null: lines at another price or rate must never stand above it. */
export const linesOf = (
  { currency, total }: { currency: Currency; total: number },
  ...known: (OrderLines | null | undefined)[]
): OrderLines | null => known.find((lines) => lines?.currency === currency && lines.total === total) ?? null;
