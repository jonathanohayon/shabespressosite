/** Months for the date picker. Pure; days are YYYY-MM-DD, months YYYY-MM. */

import { addDays, type ShopDate } from "@/lib/catalog/dates";

export type Month = string;

export const monthOf = (day: ShopDate): Month => day.slice(0, 7);
export const firstDay = (month: Month): ShopDate => `${month}-01`;
export const lastDay = (month: Month): ShopDate => addDays(firstDay(addMonths(month, 1)), -1);

export function addMonths(month: Month, count: number): Month {
  const at = new Date(`${month}-01T00:00:00Z`);
  at.setUTCMonth(at.getUTCMonth() + count);
  return at.toISOString().slice(0, 7);
}

/** Weeks from Sunday to Saturday; null outside the month. */
export function weeksOf(month: Month): (ShopDate | null)[][] {
  const start = new Date(`${firstDay(month)}T00:00:00Z`).getUTCDay();
  const length = Number(lastDay(month).slice(8));
  return Array.from({ length: Math.ceil((start + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const date = week * 7 + column - start;
      return date >= 0 && date < length ? addDays(firstDay(month), date) : null;
    }));
}

export type Choice = { from: ShopDate; to: ShopDate | null };

/** The first day, then the last one. A day before the first one starts again from there. */
export const pick = ({ from, to }: Choice, day: ShopDate): Choice => (to !== null || day < from ? { from: day, to: null } : { from, to: day });
