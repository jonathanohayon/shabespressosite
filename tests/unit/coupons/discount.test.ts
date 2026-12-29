import { describe, expect, it } from "vitest";
import { applyCoupon, canCostNothing, type CouponRule } from "@/lib/coupons/discount";

const rule = (over: Partial<CouponRule>): CouponRule => ({
  code: "SAMPLE", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false, ...over,
});
const small = (quantity = 1) => ({ id: "small", price: 249, quantity });
const large = (quantity = 1) => ({ id: "large", price: 990, quantity });
const usd = { tenThousandths: 33_330 };
const amounts = (...args: Parameters<typeof applyCoupon>) => {
  const result = applyCoupon(...args);
  if (!result.ok) throw new Error(result.reason);
  return result.amounts;
};

describe("in shekels", () => {
  it.each([
    ["a percentage, rounded once in the buyer's favour", rule({}), [small()], 25, { small: 2500 }],
    ["a percentage of each machine", rule({}), [small(2), large()], 149, { small: 4987, large: 9913 }],
    ["an amount off each machine", rule({ type: "amount", value: 50 }), [small(2), large()], 150, { small: 10000, large: 5000 }],
    ["an amount above a price stops at the price", rule({ type: "amount", value: 300 }), [small(2), large()], 798, { small: 49800, large: 30000 }],
    ["one product only", rule({ value: 50, productId: "large" }), [small(), large()], 495, { large: 49500 }],
    ["once per order, of two the same", rule({ value: 50, oncePerOrder: true }), [small(2)], 125, { small: 12500 }],
    ["once per order, the cheapest", rule({ type: "amount", value: 50, oncePerOrder: true }), [large(), small(3)], 50, { small: 5000 }],
    ["an amount with a minimum, once over 3 machines", rule({ type: "amount", value: 100, minimumSubtotal: 500 }), [small(3)], 100, { small: 10000 }],
    ["an amount with a minimum, over two products", rule({ type: "amount", value: 100, minimumSubtotal: 500 }), [small(3), large()], 100, { small: 4301, large: 5699 }],
    ["a sale price, on each machine", rule({ type: "fixed_price", value: 199, productId: "small" }), [small(2), large()], 100, { small: 10000 }],
    ["a sale price, once per order", rule({ type: "fixed_price", value: 199, productId: "small", oncePerOrder: true }), [small(2)], 50, { small: 5000 }],
    ["2 bought, 1 free: the cheapest", rule({ type: "buy_get", value: 2, freeQuantity: 1 }), [large(2), small()], 249, { small: 24900 }],
    ["1 bought, 2 free, over two products", rule({ type: "buy_get", value: 1, freeQuantity: 2 }), [large(2), small()], 1239, { small: 24900, large: 99000 }],
    ["buy and get, once however many", rule({ type: "buy_get", value: 1, freeQuantity: 1 }), [small(6)], 249, { small: 24900 }],
    ["buy and get, of one product", rule({ type: "buy_get", value: 1, freeQuantity: 1, productId: "large" }), [large(2), small(2)], 990, { large: 99000 }],
    ["everything", rule({ value: 100 }), [small(), large()], 1239, { small: 24900, large: 99000 }],
  ])("%s", (_name, coupon, lines, discount, shares) => {
    const result = amounts(coupon, lines, 35);
    expect(result).toMatchObject({ discount, shares, shippingCost: 35, shippingWaived: 0 });
    expect(result.total).toBe(result.subtotal - discount + 35);
  });

  it("free shipping takes the delivery off and nothing else", () => {
    const free = rule({ type: "free_shipping", value: 0 });
    expect(amounts(free, [small()], 35)).toMatchObject({ discount: 0, shippingCost: 0, shippingWaived: 35, total: 249 });
    for (const none of [0, null]) expect(amounts(free, [small()], none)).toMatchObject({ shippingWaived: 0, total: 249 });
    expect(amounts(rule({}), [small()], null).total).toBe(224);
  });

  it("says why it does not apply", () => {
    const minimum = rule({ minimumSubtotal: 500 });
    expect(applyCoupon(minimum, [small(2)], 35)).toEqual({ ok: false, reason: "minimum_not_reached", minimum: 500 });
    expect(applyCoupon(minimum, [small(3)], 35).ok).toBe(true);
    // In shekels, whatever money is shown.
    expect(applyCoupon(minimum, [small(2)], 35, usd)).toMatchObject({ minimum: 500 });
    const gift = rule({ type: "buy_get", value: 2, freeQuantity: 1, productId: "small" });
    expect(applyCoupon(gift, [small(2), large(5)], 35)).toEqual({ ok: false, reason: "quantity_not_reached", quantity: 3, free: 1 });
    expect(applyCoupon(gift, [small(3)], 35).ok).toBe(true);
    // A sale price never raises a price.
    const dearer = [249, 300].map((value) => [rule({ type: "fixed_price", value, productId: "small" }), [small()]] as const);
    for (const [coupon, lines] of [[rule({ productId: "large" }), [small()]], [rule({}), []], [gift, [large(3)]], ...dearer] as const) {
      expect(applyCoupon(coupon, [...lines], 35)).toEqual({ ok: false, reason: "not_applicable" });
    }
  });
});

it("in dollars, a free machine is entirely free and a sale price rounds the discount down", () => {
  expect(amounts(rule({ type: "buy_get", value: 1, freeQuantity: 1 }), [small(2)], 0, usd)).toMatchObject({ subtotal: 150, discount: 75, total: 75 });
  expect(amounts(rule({ type: "fixed_price", value: 199, productId: "small" }), [small()], 0, usd)).toMatchObject({ discount: 15, total: 60 });
});

it("in dollars, rounds the discount down, except when nothing is left to pay", () => {
  expect(amounts(rule({}), [small()], 75, usd)).toEqual({
    unitPrices: { small: 75 }, subtotal: 75, discount: 7, shares: { small: 700 }, shippingCost: 23, shippingWaived: 0, total: 91,
  });
  expect(amounts(rule({ value: 100 }), [small(2)], 0, usd).total).toBe(0);
  expect(amounts(rule({ type: "free_shipping", value: 0 }), [small()], 75, usd)).toMatchObject({ shippingWaived: 23, total: 75 });
});

it("always adds up, never goes below 0 and never touches the delivery", () => {
  let seed = 7;
  const pick = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % max;
  for (let i = 0; i < 20_000; i++) {
    const lines = ["a", "b", "c"].slice(0, 1 + pick(3)).map((id) => ({ id, price: 1 + pick(2000), quantity: 1 + pick(5) }));
    const type = (["amount", "percent"] as const)[pick(2)];
    const kind = pick(3);
    const coupon = rule({
      type, value: 1 + pick(type === "percent" ? 100 : 2500),
      productId: kind === 0 && pick(2) ? "a" : null, minimumSubtotal: kind === 1 ? 1 : null, oncePerOrder: kind === 2,
    });
    const extra = pick(4);
    if (extra === 0) Object.assign(coupon, { type: "fixed_price", value: 1 + pick(lines[0].price), productId: "a", minimumSubtotal: null });
    if (extra === 1) Object.assign(coupon, { type: "buy_get", value: 1 + pick(3), freeQuantity: 1 + pick(3), minimumSubtotal: null, oncePerOrder: false });
    const delivery = pick(80);
    if (extra < 2 && !applyCoupon(coupon, lines, delivery).ok) continue;
    const shekels = amounts(coupon, lines, delivery);
    const rate = { tenThousandths: 25_000 + pick(20_000) };
    const foreign = amounts(coupon, lines, delivery, rate);
    for (const result of [shekels, foreign]) {
      const { subtotal, discount, shares, shippingCost, total, unitPrices } = result;
      if (
        ![discount, total, ...Object.values(shares)].every(Number.isInteger) ||
        discount < 0 || discount > subtotal || total !== subtotal - discount + shippingCost ||
        Object.values(shares).reduce((sum, share) => sum + share, 0) !== discount * 100 ||
        lines.some(({ id, quantity }) => (shares[id] ?? 0) < 0 || (shares[id] ?? 0) > unitPrices[id] * quantity * 100)
      ) throw new Error(JSON.stringify({ coupon, lines, delivery, rate, result }));
    }
    // Free in one money is free in the other: the free path is chosen in shekels.
    if ((shekels.total === 0) !== (foreign.total === 0)) throw new Error(JSON.stringify({ coupon, lines, delivery, rate }));
  }
});

it("knows which coupons can bring a machine to 0", () => {
  const products = [{ id: "small", price: 249 }, { id: "large", price: 990 }];
  const can = (over: Partial<CouponRule>) => canCostNothing(rule(over), products);
  expect([can({ value: 100 }), can({ type: "amount", value: 249 }), can({ type: "amount", value: 500, minimumSubtotal: 500 })]).toEqual([true, true, true]);
  const cheap = (over: Partial<CouponRule>, price: number) => canCostNothing(rule(over), [{ id: "small", price }]);
  expect([cheap({ value: 99 }, 90), cheap({ value: 91 }, 10), cheap({ value: 99 }, 100), cheap({ value: 90 }, 10)]).toEqual([true, true, false, false]);
  expect([
    can({ value: 99 }), can({ type: "amount", value: 248 }), can({ type: "amount", value: 249, productId: "large" }),
    can({ type: "amount", value: 300, minimumSubtotal: 500 }), can({ type: "free_shipping", value: 0 }),
    can({ type: "fixed_price", value: 1, productId: "small" }), can({ type: "buy_get", value: 1, freeQuantity: 9 }),
  ]).toEqual(Array(7).fill(false));
});
