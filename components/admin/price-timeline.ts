import { addDays, type ShopDate } from "@/lib/catalog/dates";
import { toSellable } from "@/lib/catalog/pricing";
import type { ProductOverride } from "@/lib/catalog/types";
import type { Product } from "@/lib/products";

export type PricePeriod = { from: ShopDate; price: number; struck: number | null };

/** What the shop will show from today on, one entry per change, using the shop's own rule. */
export function priceTimeline(base: Product, override: ProductOverride, today: ShopDate): PricePeriod[] {
  const { startsOn, endsOn } = override.sale ?? { startsOn: null, endsOn: null };
  const days = [today, startsOn, endsOn && addDays(endsOn, 1)]
    .filter((d): d is ShopDate => d !== null && d >= today)
    .sort();

  const periods: PricePeriod[] = [];
  for (const from of days) {
    // Noon UTC is the same calendar day in Jerusalem all year round.
    const { price, originalPrice } = toSellable(base, override, new Date(`${from}T12:00:00Z`));
    const struck = originalPrice > price ? originalPrice : null;
    const last = periods.at(-1);
    if (last?.price !== price || last.struck !== struck) periods.push({ from, price, struck });
  }
  return periods;
}
