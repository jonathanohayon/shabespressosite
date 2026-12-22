/** Shekels to dollars. Pure: the rate itself comes from `lib/orders/dollar-rate.ts`. */

/** Shekels for one dollar, in ten-thousandths: 3.333 is 33330. Whole, so nothing drifts. */
export type DollarRate = { tenThousandths: number; publishedAt: Date };

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_RATE_AGE_MS = 7 * DAY_MS;

/** Rounded up to a whole dollar: the shop never sells under its shekel price for a rounding. */
export const toDollars = (shekels: number, rate: DollarRate): number =>
  Math.ceil((shekels * 10_000) / rate.tenThousandths);

/** The Bank publishes nothing on Saturdays and holidays, but never pauses for a week. */
export const isFresh = (rate: DollarRate, now: Date): boolean =>
  now.getTime() - rate.publishedAt.getTime() <= MAX_RATE_AGE_MS;

/** More than 10 % away from the last good rate. */
export const isJump = (from: DollarRate, to: DollarRate): boolean =>
  Math.abs(to.tenThousandths - from.tenThousandths) * 10 > from.tenThousandths;

/** null = not a rate we can read, or one from the future. */
export function parseDollarRate(body: unknown, now: Date): DollarRate | null {
  if (typeof body !== "object" || body === null) return null;
  const { key, currentExchangeRate: value, unit, lastUpdate } = body as Record<string, unknown>;
  if (key !== "USD" || unit !== 1 || typeof value !== "number" || typeof lastUpdate !== "string") return null;
  const tenThousandths = Math.round(value * 10_000);
  const publishedAt = new Date(lastUpdate);
  if (!(tenThousandths >= 10_000 && tenThousandths <= 100_000)) return null;
  if (!(publishedAt.getTime() <= now.getTime() + DAY_MS)) return null;
  return { tenThousandths, publishedAt };
}
