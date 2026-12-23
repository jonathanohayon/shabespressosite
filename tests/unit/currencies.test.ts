import { expect, it } from "vitest";
import { currencyOf, currencySymbol, payableAbroad } from "@/config/currencies";
import { COUNTRIES } from "@/lib/countries";

it("gives each delivery country its money, and shekels to all others", () => {
  const paying = (currency: string) => COUNTRIES.filter(({ code }) => currencyOf(code) === currency).map(({ code }) => code).sort();
  expect(paying("USD")).toEqual(["US"]);
  expect(paying("EUR")).toEqual([
    "AD", "AT", "BE", "BG", "BL", "CY", "DE", "EE", "ES", "FI", "FR", "GF", "GP", "GR", "HR", "IE", "IT", "LT", "LU", "LV",
    "MC", "ME", "MF", "MQ", "MT", "NL", "PM", "PT", "RE", "SI", "SK", "SM", "TF", "VA", "XK", "YT",
  ]);
  expect(["IL", "GB", "CH", "NC", "PF", ""].map(currencyOf)).toEqual(Array(6).fill("ILS"));
  expect((["ILS", "USD", "EUR"] as const).map(currencySymbol)).toEqual(["₪", "$", "€"]);
});

it("charges shekels in Israel, and lets buyers everywhere else choose", () => {
  expect(COUNTRIES.filter(({ code }) => !payableAbroad(code)).map(({ code }) => code)).toEqual(["IL"]);
  expect(payableAbroad("")).toBe(false);
});
