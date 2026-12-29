import { expect, it } from "vitest";
import { hypInvoiceLines } from "@/lib/invoice-lines";
import type { Order } from "@/lib/payment/order";
import { customer } from "./helpers";

const order = (over: Partial<Order> = {}): Order => ({
  id: "SB1", locale: "fr", items: [{ product: { id: "soprano", name: "Soprano", price: 249 }, quantity: 2 }],
  shipping: { method: "home", cost: 35 }, customer: { ...customer, country: "IL" }, subtotal: 498, total: 533, ...over,
});
const half = { id: "1", code: "HALF", type: "percent" as const, value: 50, shippingWaived: 0 };

/** As Hyp adds them up: it refuses the payment when this is not the amount. */
const sum = (lines: string) =>
  [...lines.matchAll(/\[0~([^~[\]]+)~(\d+)~(\d+)\]/g)].reduce((total, [, , quantity, price]) => total + Number(quantity) * Number(price), 0);

it("lists the machines and the delivery, in Hyp's own format", () => {
  expect(hypInvoiceLines(order())).toBe("[0~Soprano~2~249][0~Livraison~1~35]");
  expect(hypInvoiceLines(order({ shipping: { method: "pickup", pickupCity: "Jerusalem", cost: 0 }, total: 498 }))).toBe("[0~Soprano~2~249]");
});

it("writes a single line when a coupon leaves agorot, or a machine at 0", () => {
  const uneven = hypInvoiceLines(order({ coupon: { ...half, discount: 125, shares: { soprano: 12_500 } }, total: 408 }));
  expect(uneven).toBe("[0~Soprano (code promo HALF) x2, Livraison x1~1~408]");
  const free = hypInvoiceLines(order({ coupon: { ...half, discount: 498, shares: { soprano: 49_800 } }, total: 35 }));
  expect(free).toBe("[0~Soprano (code promo HALF) x2, Livraison x1~1~35]");
});

it("always adds up to the amount, whatever the names hold", () => {
  const strange = order({ items: [{ product: { id: "x", name: "A~[b]", price: 249 }, quantity: 2 }] });
  for (const o of [order(), strange, order({ total: 500 }), order({ coupon: { ...half, discount: 124, shares: { soprano: 12_400 } }, total: 409 })]) {
    expect(sum(hypInvoiceLines(o))).toBe(o.total);
  }
});
