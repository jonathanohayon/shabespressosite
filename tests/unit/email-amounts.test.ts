import { expect, it } from "vitest";
import { renderOrderEmail } from "@/lib/email/render";
import { products } from "@/lib/products";

const product = { ...products[0], price: 1920 };
const order = {
  customer: { firstName: "Test", lastName: "Buyer", email: "t@example.com", phone: "0", address: "1", city: "X", country: "FR" },
  items: [{ product, quantity: 1 }],
  shipping: { method: "home" as const, cost: 75 },
  total: 1995,
  orderId: "SB1",
};
const inMoney = (currency: "USD" | "EUR") => ({
  currency, unitPrices: { [product.id]: 1500 }, subtotal: 1500, shippingCost: 20, total: 1520, rate: 3.5, rateDate: "2026-12-22T13:20:00.000Z",
});
const amounts = (html: string) => [...html.matchAll(/>([^<>]*[₪$€][^<>]*)</g)].map(([, text]) => text.trim());

it.each([
  ["fr", ["1\u202f500\u00a0€", "20\u00a0€", "1\u202f500\u00a0€", "1\u202f520\u00a0€"]],
  ["en", ["€1,500", "€20", "€1,500", "€1,520"]],
  ["he", ["€1,500", "€20", "€1,500", "€1,520"]],
])("writes euros in the %s e-mail", (locale, expected) => {
  const { html } = renderOrderEmail({ ...order, locale, foreign: inMoney("EUR") });
  expect(amounts(html).sort()).toEqual([...expected].sort());
});

it.each(["fr", "en", "he"])("keeps the sign first for dollars and shekels in the %s e-mail", (locale) => {
  expect(amounts(renderOrderEmail({ ...order, locale, foreign: inMoney("USD") }).html)).toContain("$1,520");
  expect(amounts(renderOrderEmail({ ...order, locale }).html)).toContain("₪1995");
});
