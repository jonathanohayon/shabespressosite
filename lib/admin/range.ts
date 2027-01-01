import { addDays, isShopDate, shopDate, type ShopDate } from "@/lib/catalog/dates";
import type { StatsRange } from "./types";

const DAYS = { today: 1, "7d": 7, "30d": 30, "90d": 90 } as const;
export const MAX_DAYS = 366;

export type Days = { from: ShopDate; to: ShopDate };

/** First and last day, both included; null when a custom range is not usable. */
export function resolveRange(
  range: StatsRange,
  now = new Date(),
): Days | null {
  if (range.preset !== "custom") {
    const to = shopDate(now);
    return { from: addDays(to, 1 - DAYS[range.preset]), to };
  }
  const { from, to } = range;
  if (!isShopDate(from) || !isShopDate(to) || from > to) return null;
  return to <= addDays(from, MAX_DAYS - 1) ? { from, to } : null;
}

/** As many days, ending the day before. */
export function previousDays({ from, to }: Days): Days {
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}
