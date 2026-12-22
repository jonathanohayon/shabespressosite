import type { ForeignCurrency } from "@/config/currencies";
import type { ForeignAmounts } from "@/lib/exchange-rate";

/** What the order costs in dollars or euros, line by line. */
export type ForeignLines = Pick<ForeignAmounts, "currency" | "unitPrices" | "shippingCost" | "subtotal" | "total">;

/** What the buyer said yes to. `lines`: null when the server gave a total the page cannot detail. */
export type AgreedForeign = { currency: ForeignCurrency; total: number; lines: ForeignLines | null };

/** The lines that make up this total, or null: lines at another rate must never stand above it. */
export const linesOf = (
  { currency, total }: { currency: ForeignCurrency; total: number },
  ...known: (ForeignLines | null | undefined)[]
): ForeignLines | null => known.find((lines) => lines?.currency === currency && lines.total === total) ?? null;
