// @vitest-environment jsdom
import { NextIntlClientProvider } from "next-intl";
import { act, createElement, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ShopPrice from "@/components/currency/ShopPrice";
import type { Currency } from "@/config/currencies";
import { CatalogProvider } from "@/context/CatalogContext";
import { CurrencyProvider, useCurrency } from "@/context/CurrencyContext";
import type { PublicCatalog } from "@/lib/catalog/types";
import { chooseCurrency, CURRENCY_KEY, HOLD_PRICES_SCRIPT } from "@/lib/currency-choice";

const BOTH = { USD: { tenThousandths: 33_330 }, EUR: { tenThousandths: 40_000 } };
type Rates = PublicCatalog["displayRates"];

let root: Root;
let box: HTMLElement;
let available: Currency[];

function Probe() {
  const shown = useCurrency();
  // eslint-disable-next-line react-hooks/globals -- the test reads the choices from outside React
  available = shown.available;
  return createElement(ShopPrice, { shekels: 295 });
}

const shop = (locale: string, displayRates: Rates) =>
  createElement(
    NextIntlClientProvider,
    { locale, messages: {} } as ComponentProps<typeof NextIntlClientProvider>,
    createElement(
      CatalogProvider,
      { catalog: { products: [], displayRates } as unknown as PublicCatalog } as ComponentProps<typeof CatalogProvider>,
      createElement(CurrencyProvider, null as unknown as ComponentProps<typeof CurrencyProvider>, createElement(Probe)),
    ),
  );
const show = async (locale: string, displayRates: Rates = BOTH) => {
  await act(async () => root.render(shop(locale, displayRates)));
  return box.textContent;
};
const choose = (currency: Currency) => act(async () => chooseCurrency(currency));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
  box = document.createElement("div");
  root = createRoot(box);
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.documentElement.removeAttribute("data-prices");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("follows the language until the buyer chooses, then keeps the choice", async () => {
  expect(await show("fr")).toBe("≈\u00a074\u00a0€");
  expect(await show("en")).toBe("≈\u00a0$89");
  expect(await show("he")).toBe("₪295");
  await choose("USD");
  expect(await show("he")).toBe("≈\u00a0$89");
  expect(await show("fr")).toBe("≈\u00a0$89");
  await choose("ILS");
  expect(await show("fr")).toBe("₪295");
});

it("reads the choice of an earlier visit, and ignores a value it does not know", async () => {
  localStorage.setItem(CURRENCY_KEY, "ILS");
  expect(await show("fr")).toBe("₪295");
  localStorage.setItem(CURRENCY_KEY, "GBP");
  await act(async () => window.dispatchEvent(new Event("storage")));
  expect(await show("he")).toBe("₪295");
});

it("shows shekels without a rate, offers only what it can show, and remembers the choice", async () => {
  await choose("EUR");
  expect(await show("fr", { ...BOTH, EUR: null })).toBe("₪295");
  expect(available).toEqual(["ILS", "USD"]);
  expect(await show("fr", { USD: null, EUR: null })).toBe("₪295");
  expect(available).toEqual(["ILS"]);
  await act(async () => root.unmount());
  root = createRoot(box);
  expect(await show("he")).toBe("≈\u00a0€74");
});

it("still changes currency when the browser blocks storage", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  await show("fr");
  await choose("USD");
  expect(await show("fr")).toBe("≈\u00a0$89");
});

it("holds prices before the first paint only for a choice the page was not made for", async () => {
  const held = (lang: string, saved: string | null) => {
    document.documentElement.removeAttribute("data-prices");
    document.documentElement.lang = lang;
    if (saved) localStorage.setItem(CURRENCY_KEY, saved);
    else localStorage.removeItem(CURRENCY_KEY);
    new Function(HOLD_PRICES_SCRIPT)();
    return document.documentElement.getAttribute("data-prices");
  };
  expect([held("fr", null), held("fr", "EUR"), held("he", "ILS")]).toEqual([null, null, null]);
  expect([held("fr", "ILS"), held("he", "EUR"), held("en", "EUR")]).toEqual(["wait", "wait", "wait"]);
});

it("releases held prices once the page has the buyer's currency", async () => {
  document.documentElement.setAttribute("data-prices", "wait");
  localStorage.setItem(CURRENCY_KEY, "USD");
  const html = renderToString(shop("fr", BOTH));
  expect(html).toContain("74\u00a0€");
  box.innerHTML = html;
  const { hydrateRoot } = await import("react-dom/client");
  await act(async () => { root = hydrateRoot(box, shop("fr", BOTH)); });
  expect(box.textContent).toBe("≈\u00a0$89");
  expect(document.documentElement.hasAttribute("data-prices")).toBe(false);
});
