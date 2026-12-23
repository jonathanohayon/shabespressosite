import { expect, it } from "vitest";
import { CURRENCIES, currencySymbol, DEFAULT_CURRENCY, payableAbroad } from "@/config/currencies";
import { COUNTRIES } from "@/lib/countries";

it("has a sign for each currency, and one of them for each language", () => {
  expect(CURRENCIES.map(currencySymbol)).toEqual(["₪", "€", "$"]);
  expect(DEFAULT_CURRENCY).toEqual({ fr: "EUR", en: "USD", he: "ILS" });
});

it("charges shekels in Israel, and lets buyers everywhere else choose", () => {
  expect(COUNTRIES.filter(({ code }) => !payableAbroad(code)).map(({ code }) => code)).toEqual(["IL"]);
  expect(payableAbroad("")).toBe(false);
});
