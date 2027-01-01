import { currencySymbol, type Currency } from "@/config/currencies";

const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export type Unit = "money" | "count";

export const formatCount = (n: number) => integer.format(n);
export const formatMoney = (shekels: number) => `${integer.format(shekels)}\u00a0₪`;
export const formatAmount = (amount: number, currency: Currency) => `${integer.format(amount)}\u00a0${currencySymbol(currency)}`;
export const formatPercent = (ratio: number) => `${decimal.format(ratio * 100)}\u00a0%`;
export const formatValue = (n: number, unit: Unit) => (unit === "money" ? formatMoney(n) : formatCount(n));

/** Clean axis steps (1, 2 or 5 × 10ⁿ), whole numbers only, at most five. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw);
  const count = Math.ceil(max / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/* Calendar days (YYYY-MM-DD) are formatted in UTC so that they never shift. */
const dayShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const instant = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jerusalem" });
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

export const formatDayShort = (day: string) => dayShort.format(utc(day));
export const formatDay = (day: string) => dayLong.format(utc(day));
/** An instant, in shop time. */
export const formatInstant = (iso: string) => instant.format(new Date(iso));
export const formatRange = (from: string, to: string) =>
  from === to ? `Le ${formatDay(from)}` : `Du ${formatDay(from)} au ${formatDay(to)}`;
/** "décembre 2026", from any day of it. */
export const formatMonth = (day: string) => month.format(utc(day));
/** Short dates, with the year once unless it changes on the way. */
export function formatPeriod(from: string, to: string): string {
  const withYear = (day: string) => `${formatDayShort(day)} ${day.slice(0, 4)}`;
  if (from === to) return withYear(from);
  return `${from.slice(0, 4) === to.slice(0, 4) ? formatDayShort(from) : withYear(from)} – ${withYear(to)}`;
}
