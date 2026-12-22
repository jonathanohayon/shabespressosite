/** Calendar days as the shop sees them. Browser-safe. */

/** YYYY-MM-DD, a calendar day in Asia/Jerusalem. */
export type ShopDate = string;

const SHOP_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jerusalem",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The shop's calendar day at an instant. Days compare as strings, so DST never matters. */
export function shopDate(at: Date): ShopDate {
  const part = Object.fromEntries(SHOP_DAY.formatToParts(at).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}`;
}

export function isShopDate(value: unknown): value is ShopDate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function addDays(date: ShopDate, days: number): ShopDate {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}
