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
  type: "amount" | "percent" | "free_shipping" | "fixed_price" | "buy_get";
  /**
   * Whole shekels off, or 1 to 100, or 0 for free shipping, or the price itself for
   * "fixed_price" (always one product), or how many machines to pay for with "buy_get".
   */
  value: number;
  /** "buy_get" only: the machines given on top of `value`, once per order, the cheapest ones. */
  freeQuantity: number | null;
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

export type CouponMismatch =
  | { reason: "minimum_not_reached"; minimum: WholeShekels }
  /** `quantity`: the machines the cart needs, the `free` ones included. */
  | { reason: "quantity_not_reached"; quantity: number; free: number }
  | { reason: "not_applicable" };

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

/** The `count` cheapest machines, as lines. */
function cheapestUnits(lines: CouponLine[], count: number): CouponLine[] {
  let left = count;
  return [...lines]
    .sort((a, b) => a.price - b.price)
    .map((line) => {
      const quantity = Math.min(left, line.quantity);
      left -= quantity;
      return { ...line, quantity };
    })
    .filter(({ quantity }) => quantity > 0);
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
  const freeQuantity = type === "buy_get" ? (rule.freeQuantity ?? 0) : 0;
  const delivery = shippingCost ?? 0;
  const inShekels = lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  if (minimumSubtotal !== null && inShekels < minimumSubtotal) {
    return { ok: false, reason: "minimum_not_reached", minimum: minimumSubtotal };
  }
  // A price that is already as low is left alone: a coupon never raises it.
  const eligible = lines.filter(({ id, price }) => (productId === null || id === productId) && (type !== "fixed_price" || price > value));
  if (!eligible.length) return { ok: false, reason: "not_applicable" };
  if (type === "buy_get" && eligible.reduce((sum, { quantity }) => sum + quantity, 0) < value + freeQuantity) {
    return { ok: false, reason: "quantity_not_reached", quantity: value + freeQuantity, free: freeQuantity };
  }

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

  /** What is taken off one machine of this price, for the types that work machine by machine. */
  const offEach = (price: number) => (type === "buy_get" ? price : type === "fixed_price" ? price - value : Math.min(value, price));
  const units = type === "buy_get" ? cheapestUnits(eligible, freeQuantity) : oncePerOrder ? cheapestUnits(eligible, 1) : eligible;
  const base = units.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const off =
    type === "percent"
      ? Math.ceil((base * value) / 100)
      : minimumSubtotal !== null
        ? Math.min(value, base)
        : units.reduce((sum, { price, quantity }) => sum + offEach(price) * quantity, 0);

  const convertedBase = units.reduce((sum, { id, quantity }) => sum + unitPrices[id] * quantity, 0);
  const discount = !rate ? off : off === base ? convertedBase : toForeignDown(off, rate);
  // An amount is the same on each machine, whatever its price.
  const perUnit = type !== "percent" && minimumSubtotal === null;
  const shares = split(discount, units.map(({ id, price, quantity }) => ({
    id,
    weight: (perUnit ? offEach(price) : price) * quantity,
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
  if (type !== "percent" && type !== "amount") return false;
  return products.some(({ id, price }) => {
    if (productId !== null && id !== productId) return false;
    const least = Math.max(price, minimumSubtotal ?? 0);
    // Rounded up like the discount: 99 % of 90 shekels is 90.
    return (type === "percent" ? Math.ceil((least * value) / 100) : value) >= least;
  });
}
