import { expect, it } from "vitest";
import { inForeign } from "@/lib/exchange-rate";
import { linesOf, type ForeignLines } from "@/lib/payment/agreed-foreign";

const at = (tenThousandths: number, currency: "USD" | "EUR" = "EUR"): ForeignLines => ({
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
