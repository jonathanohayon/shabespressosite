import { expect, it } from "vitest";
import { inForeign } from "@/lib/exchange-rate";
import { linesOf, type OrderLines } from "@/lib/payment/agreed-lines";

const at = (tenThousandths: number, currency: "USD" | "EUR" = "EUR"): OrderLines => ({
  currency,
  ...inForeign([{ id: "soprano", price: 295, quantity: 2 }], 75, { tenThousandths }),
});
const agreed = at(38_500);
const moved = at(35_000);

it("keeps the agreed lines when the rate moves or goes away", () => {
  expect([agreed.total, moved.total]).toEqual([174, 192]);
  expect(linesOf(agreed, agreed, moved)).toBe(agreed);
  expect(linesOf(agreed, agreed, null)).toBe(agreed);
});

it("takes the new lines once the page has those of the new total", () => {
  expect(linesOf({ currency: "EUR", total: 192 }, agreed, moved)).toBe(moved);
});

it("gives no lines rather than some that do not add up to the total", () => {
  expect(linesOf({ currency: "EUR", total: 192 }, agreed, at(33_000))).toBeNull();
  expect(linesOf({ currency: "EUR", total: 192 }, null, undefined)).toBeNull();
});

it("never takes the same number in another currency", () => {
  expect(linesOf(agreed, at(38_500, "USD"))).toBeNull();
});

it("follows the same rule in shekels", () => {
  const shekels = (price: number): OrderLines => ({
    currency: "ILS", unitPrices: { soprano: price }, subtotal: 2 * price, shippingCost: 35, total: 2 * price + 35,
  });
  const [old, now] = [shekels(295), shekels(330)];
  expect(linesOf({ currency: "ILS", total: 695 }, old, now)).toBe(now);
  expect(linesOf({ currency: "ILS", total: 695 }, old)).toBeNull();
  expect(linesOf({ currency: "ILS", total: 625 }, old, now)).toBe(old);
});
