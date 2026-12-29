/** Shekels to dollars or euros. Pure: the rates themselves come from `lib/orders/rates.ts`. */

import type { ForeignCurrency } from "@/config/currencies";

/** Shekels for one dollar or euro, in ten-thousandths: 3.333 is 33330. Whole, so nothing drifts. */
export type ExchangeRate = { tenThousandths: number; publishedAt: Date };

/** null = no price in that currency now. */
export type Rates = Record<ForeignCurrency, ExchangeRate | null>;

/** What a buyer abroad pays, in whole dollars or euros, and where it comes from. */
export type ForeignAmounts = {
  currency: ForeignCurrency;
  /** By product id. */
  unitPrices: Record<string, number>;
  /** Customs included. */
  shippingCost: number;
  /** The part of `shippingCost` for customs. Absent = none. */
  customs?: number;
  subtotal: number;
  /** Taken off by a coupon: total = subtotal - discount + shippingCost. Absent = none. */
  discount?: number;
  /** The discount by product id, in cents. */
  shares?: Record<string, number>;
  total: number;
  /** Shekels for one dollar or euro, such as 3.333. */
  rate: number;
  /** When the Bank published it, ISO in UTC. */
  rateDate: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_RATE_AGE_MS = 7 * DAY_MS;

/** Rounded up to a whole dollar or euro: the shop never sells under its shekel price for a rounding. */
export const toForeign = (shekels: number, rate: Pick<ExchangeRate, "tenThousandths">): number =>
  Math.ceil((shekels * 10_000) / rate.tenThousandths);

/** Each unit price and the delivery are rounded up, then added: the same sum in the cart and on the server. */
export function inForeign(
  lines: { id: string; price: number; quantity: number }[],
  shippingCost: number,
  rate: Pick<ExchangeRate, "tenThousandths">,
): Pick<ForeignAmounts, "unitPrices" | "shippingCost" | "subtotal" | "total"> {
  const unitPrices = Object.fromEntries(lines.map(({ id, price }) => [id, toForeign(price, rate)]));
  const subtotal = lines.reduce((sum, { id, quantity }) => sum + unitPrices[id] * quantity, 0);
  const shipping = toForeign(shippingCost, rate);
  return { unitPrices, shippingCost: shipping, subtotal, total: subtotal + shipping };
}

/** The Bank publishes nothing on Saturdays and holidays, but never pauses for a week. */
export const isFresh = (rate: ExchangeRate, now: Date): boolean =>
  now.getTime() - rate.publishedAt.getTime() <= MAX_RATE_AGE_MS;

/** More than 10 % away from the last good rate. */
export const isJump = (from: ExchangeRate, to: ExchangeRate): boolean =>
  Math.abs(to.tenThousandths - from.tenThousandths) * 10 > from.tenThousandths;

/** null = not a rate we can read, or one from the future. */
export function parseRate(body: unknown, currency: ForeignCurrency, now: Date): ExchangeRate | null {
  if (typeof body !== "object" || body === null) return null;
  const { key, currentExchangeRate: value, unit, lastUpdate } = body as Record<string, unknown>;
  if (key !== currency || unit !== 1 || typeof value !== "number" || typeof lastUpdate !== "string") return null;
  const tenThousandths = Math.round(value * 10_000);
  const publishedAt = new Date(lastUpdate);
  if (!(tenThousandths >= 10_000 && tenThousandths <= 100_000)) return null;
  if (!(publishedAt.getTime() <= now.getTime() + DAY_MS)) return null;
  return { tenThousandths, publishedAt };
}
