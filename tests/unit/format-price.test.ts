import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { Currency } from "@/config/currencies";
import type { Locale } from "@/config/locales";
import { formatPrice } from "@/lib/format-price";

let locale: Locale;
vi.mock("next-intl", () => ({ useLocale: () => locale }));

const NB = "\u00a0";
const CASES: [Locale, Record<Currency, string>][] = [
  ["fr", { ILS: "₪1,920", USD: "$1,920", EUR: `1\u202f920${NB}€` }],
  ["en", { ILS: "₪1,920", USD: "$1,920", EUR: "€1,920" }],
  ["he", { ILS: "₪1,920", USD: "$1,920", EUR: "€1,920" }],
];

it.each(CASES)("writes prices on %s pages", async (page, expected) => {
  const { default: Price } = await import("@/components/Price");
  locale = page;
  for (const currency of ["ILS", "USD", "EUR"] as const) {
    expect(formatPrice(1920, currency, page)).toBe(expected[currency]);
    const html = renderToStaticMarkup(createElement(Price, { amount: 1920, currency }));
    expect(html.replace(/<[^>]*>/g, "")).toBe(expected[currency]);
  }
});

it("puts a no-break space before the euro in French", () => {
  expect(formatPrice(174, "EUR", "fr")).toBe(`174${NB}€`);
});
