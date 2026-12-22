import { describe, expect, it } from "vitest";
import { isFresh, isJump, parseDollarRate, toDollars } from "@/lib/exchange-rate";

const NOW = new Date("2026-12-22T18:00:00Z");
const rate = (tenThousandths: number, publishedAt = NOW) => ({ tenThousandths, publishedAt });
const ANSWER = { key: "USD", currentExchangeRate: 3.333, currentChange: 0.1, unit: 1, lastUpdate: "2026-12-22T13:20:05.1234567Z" };

it("rounds up to a whole dollar, and never past an exact one", () => {
  expect(toDollars(249, rate(33330))).toBe(75);
  // 251 / 2.51 is 100.00000000000001 in plain decimals.
  expect(toDollars(251, rate(25100))).toBe(100);
  expect(toDollars(252, rate(25100))).toBe(101);
  expect(toDollars(0, rate(33330))).toBe(0);
});

it("reads the Bank's answer", () => {
  expect(parseDollarRate(ANSWER, NOW)).toEqual({ tenThousandths: 33330, publishedAt: new Date("2026-12-22T13:20:05.123Z") });
});

it.each([
  null,
  "3.333",
  { ...ANSWER, key: "EUR" },
  { ...ANSWER, unit: 100 },
  { ...ANSWER, currentExchangeRate: "3.333" },
  { ...ANSWER, currentExchangeRate: 0 },
  { ...ANSWER, currentExchangeRate: 333.3 },
  { ...ANSWER, lastUpdate: "soon" },
  { ...ANSWER, lastUpdate: "2027-12-22T13:20:05Z" },
])("refuses %j", (body) => {
  expect(parseDollarRate(body, NOW)).toBeNull();
});

describe("limits", () => {
  it("trusts a rate for seven days", () => {
    expect(isFresh(rate(33330, new Date("2026-12-15T18:00:00Z")), NOW)).toBe(true);
    expect(isFresh(rate(33330, new Date("2026-12-15T17:59:59Z")), NOW)).toBe(false);
  });
  it("calls more than 10 % a jump, both ways", () => {
    expect([27000, 33000].map((to) => isJump(rate(30000), rate(to)))).toEqual([false, false]);
    expect([26999, 33001].map((to) => isJump(rate(30000), rate(to)))).toEqual([true, true]);
  });
});
