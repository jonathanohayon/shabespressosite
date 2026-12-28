import { beforeEach, expect, it, vi } from "vitest";
import type { OrderCoupon } from "@/lib/coupons/types";
import { renderOrderEmail } from "@/lib/email/render";
import type { Order } from "@/lib/payment/order";
import { sendInvoice } from "@/lib/yeshinvoice";
import { customer, useFakeEnv } from "../payment/helpers";

const coupon: OrderCoupon = { id: "1", code: "HALF", type: "percent", value: 50, discount: 125, shares: { soprano: 12_500 }, shippingWaived: 0 };
const order = (over: Partial<Order> = {}): Order => ({
  id: "SB0123456789ABCD", locale: "en", items: [{ product: { id: "soprano", name: "Soprano", price: 249 }, quantity: 3 }],
  shipping: { method: "home", cost: 35 }, customer: { ...customer, country: "IL" }, subtotal: 747, total: 657, paidWith: "hyp", coupon, ...over,
});
let body: Record<string, unknown>;
beforeEach(() => {
  useFakeEnv();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return Response.json({ Success: true });
  });
});

it("writes the price paid, in lines that add up to the agora", async () => {
  await sendInvoice(order());
  expect(body).toMatchObject({
    Coupons: [],
    OrderDetails: { total: "657.00" },
    Products: [
      { description: "Soprano (coupon HALF)", quantity: 2, price: 207.33 },
      { description: "Soprano (coupon HALF)", quantity: 1, price: 207.34 },
      { description: "Shipping", quantity: 1, price: 35 },
    ],
  });
  const lines = body.Products as { quantity: number; price: number }[];
  expect(lines.reduce((sum, { quantity, price }) => sum + Math.round(price * 100) * quantity, 0)).toBe(65_700);
});

it("does the same in dollars, and leaves a machine without a discount as it is", async () => {
  await sendInvoice(order({
    paidWith: "paypal",
    foreign: {
      currency: "USD", unitPrices: { soprano: 75 }, subtotal: 225, discount: 37, shares: { soprano: 3_700 }, shippingCost: 11, total: 199,
      rate: 3.333, rateDate: "2026-12-22T13:20:05.109Z",
    },
  }));
  const items = body.items as { Quantity: number; Price: number }[];
  expect(items.reduce((sum, { Quantity, Price }) => sum + Math.round(Price * 100) * Quantity, 0)).toBe(19_900);
  await sendInvoice(order({ coupon: { ...coupon, type: "free_shipping", discount: 0, shares: {}, shippingWaived: 35 }, shipping: { method: "home", cost: 0 } }));
  expect(body.Products).toEqual([expect.objectContaining({ description: "Soprano", quantity: 3, price: 249 })]);
});

it("shows the discount in the e-mail, in each language", () => {
  for (const [locale, word] of [["en", "Discount"], ["fr", "Remise"], ["he", "הנחה"]]) {
    const { html } = renderOrderEmail({ ...order(), locale, orderId: "SB1" });
    expect(html).toContain(`${word} · HALF`);
    expect(html).toContain('<span dir="ltr">−₪125</span>');
    expect(html).toContain(">₪657<");
  }
  expect(renderOrderEmail({ ...order({ coupon: null }), orderId: "SB1" }).html).not.toContain("Discount");
});
