/**
 * What a coupon takes off an order. Pure and browser-safe: the cart shows what the
 * server charges because both use this function. It does not know whether the coupon
 * may still be used: only the server does.
 */

import { inForeign, type ExchangeRate } from "@/lib/exchange-rate";
import type { WholeShekels } from "@/lib/catalog/types";

/** The part of a coupon that a buyer who typed its code may see. */
export type CouponRule = {
  /** As the shop wrote it. */
  code: string;
  type: "amount" | "percent" | "free_shipping";
  /** Whole shekels, or 1 to 100, or 0 for free shipping. */
  value: number;
  /** null = every product. */
  productId: string | null;
  /** Of the products, delivery excluded. With it, an amount is taken once off the whole order. */
  minimumSubtotal: WholeShekels | null;
  /** Only the cheapest machine the coupon is for. Otherwise each of them. */
  oncePerOrder: boolean;
};

export type CouponLine = { id: string; price: WholeShekels; quantity: number };

/** Whole amounts, in shekels or in the money of the rate given. total = subtotal - discount + shippingCost. */
export type DiscountedAmounts = {
  /** By product id, before the discount. */
  unitPrices: Record<string, number>;
  subtotal: number;
  discount: number;
  /** The discount by product id, in hundredths. They add up to `discount` exactly. */
  shares: Record<string, number>;
  /** What the buyer pays: 0 with free shipping. */
  shippingCost: number;
  /** What free shipping took off. */
  shippingWaived: number;
  total: number;
};

export type CouponMismatch = { reason: "minimum_not_reached"; minimum: WholeShekels } | { reason: "not_applicable" };

/** Like `toForeign`, but down: here a rounding up would be the shop's loss. */
const toForeignDown = (shekels: number, { tenThousandths }: Pick<ExchangeRate, "tenThousandths">): number =>
  Math.floor((shekels * 10_000) / tenThousandths);

/**
 * Splits `whole` by weight, in hundredths, never above the price of a line (`room`, whole).
 * What the roundings leave goes to the first lines with room.
 */
function split(whole: number, lines: { id: string; weight: number; room: number }[]): Record<string, number> {
  const weights = lines.reduce((sum, { weight }) => sum + weight, 0);
  const shares = lines.map(({ weight, room }) => Math.min(room * 100, Math.floor((whole * 100 * weight) / weights)));
  let left = whole * 100 - shares.reduce((sum, share) => sum + share, 0);
  lines.forEach(({ room }, i) => {
    const more = Math.min(left, room * 100 - shares[i]);
    shares[i] += more;
    left -= more;
  });
  return Object.fromEntries(lines.map(({ id }, i) => [id, shares[i]]));
}

/**
 * `rate` = in dollars or euros. The discount is decided in shekels, rounded up to a whole
 * one, then converted and rounded down; only one that leaves no shekel leaves no dollar.
 * `shippingCost` null = delivery not chosen yet: counted as 0. Never throws.
 */
export function applyCoupon(
  rule: Omit<CouponRule, "code">,
  lines: CouponLine[],
  shippingCost: WholeShekels | null,
  rate?: Pick<ExchangeRate, "tenThousandths"> | null,
): { ok: true; amounts: DiscountedAmounts } | ({ ok: false } & CouponMismatch) {
  const { type, value, productId, minimumSubtotal, oncePerOrder } = rule;
  const delivery = shippingCost ?? 0;
  const inShekels = lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  if (minimumSubtotal !== null && inShekels < minimumSubtotal) {
    return { ok: false, reason: "minimum_not_reached", minimum: minimumSubtotal };
  }
  const eligible = lines.filter(({ id }) => productId === null || id === productId);
  if (!eligible.length) return { ok: false, reason: "not_applicable" };

  const plain = rate
    ? inForeign(lines, delivery, rate)
    : {
        unitPrices: Object.fromEntries(lines.map(({ id, price }) => [id, price])),
        subtotal: inShekels,
        shippingCost: delivery,
        total: inShekels + delivery,
      };
  const { unitPrices, subtotal } = plain;
  if (type === "free_shipping") {
    const amounts = { unitPrices, subtotal, discount: 0, shares: {}, shippingCost: 0, shippingWaived: plain.shippingCost, total: subtotal };
    return { ok: true, amounts };
  }

  const cheapest = eligible.reduce((low, line) => (line.price < low.price ? line : low));
  const units = oncePerOrder ? [{ ...cheapest, quantity: 1 }] : eligible;
  const base = units.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const off =
    type === "percent"
      ? Math.ceil((base * value) / 100)
      : minimumSubtotal !== null
        ? Math.min(value, base)
        : units.reduce((sum, { price, quantity }) => sum + Math.min(value, price) * quantity, 0);

  const convertedBase = units.reduce((sum, { id, quantity }) => sum + unitPrices[id] * quantity, 0);
  const discount = !rate ? off : off === base ? convertedBase : toForeignDown(off, rate);
  // An amount is the same on each machine, whatever its price.
  const perUnit = type === "amount" && minimumSubtotal === null;
  const shares = split(discount, units.map(({ id, price, quantity }) => ({
    id,
    weight: (perUnit ? Math.min(value, price) : price) * quantity,
    room: unitPrices[id] * quantity,
  })));
  return {
    ok: true,
    amounts: {
      unitPrices, subtotal, discount, shares, shippingWaived: 0,
      shippingCost: plain.shippingCost,
      total: subtotal - discount + plain.shippingCost,
    },
  };
}

/**
 * For the admin's warning: with today's prices, this coupon can bring a machine, or a whole
 * order with a minimum, to 0. `products`: id and price, sale included.
 */
export function canCostNothing(
  { type, value, productId, minimumSubtotal }: Pick<CouponRule, "type" | "value" | "productId" | "minimumSubtotal">,
  products: { id: string; price: WholeShekels }[],
): boolean {
  if (type === "free_shipping") return false;
  return products.some(({ id, price }) => {
    if (productId !== null && id !== productId) return false;
    const least = Math.max(price, minimumSubtotal ?? 0);
    // Rounded up like the discount: 99 % of 90 shekels is 90.
    return (type === "percent" ? Math.ceil((least * value) / 100) : value) >= least;
  });
}
