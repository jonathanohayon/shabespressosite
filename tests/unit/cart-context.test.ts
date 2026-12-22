// @vitest-environment jsdom
import { act, createElement, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CartProvider, useCart } from "@/context/CartContext";
import { CatalogProvider } from "@/context/CatalogContext";
import type { PublicCatalog } from "@/lib/catalog/types";
import { products } from "@/lib/products";

const KEY = "shabespresso-cart-v1";
const [first, second] = products;
const catalog = { products: [] } as unknown as PublicCatalog;

let cart: ReturnType<typeof useCart>;
let seen: string[];
let root: Root | null;

function Probe() {
  const value = useCart();
  // eslint-disable-next-line react-hooks/globals -- the test reads the cart from outside React
  cart = value;
  seen.push(`${value.hydrated}:${value.totalItems}`);
  return null;
}

const Providers = () => {
  const inside = createElement(CartProvider, null, createElement(Probe));
  return createElement(CatalogProvider, { catalog } as ComponentProps<typeof CatalogProvider>, inside);
};

/** The language is in the address, above the providers: changing it mounts a new cart. */
const shop = (locale: string) =>
  createElement(Providers, { key: locale });

const open = async (locale: string) => {
  root ??= createRoot(document.createElement("div"));
  await act(async () => root!.render(shop(locale)));
};
const close = async () => {
  await act(async () => root?.unmount());
  root = null;
};
const lines = () => cart.items.map(({ product, quantity }) => [product.id, quantity]);
const stored = () => JSON.parse(window.localStorage.getItem(KEY) ?? "null");

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  window.localStorage.clear();
  seen = [];
  root = null;
});
afterEach(close);

async function fill() {
  await open("fr");
  await act(async () => {
    cart.addItem(first);
    cart.addItem(first);
    cart.addItem(second);
  });
}
const FILLED = [[first.id, 2], [second.id, 1]];

it("keeps the cart after a reload", async () => {
  await fill();
  await close();
  await open("fr");
  expect(lines()).toEqual(FILLED);
  expect(stored()).toEqual(FILLED.map(([id, quantity]) => ({ id, quantity })));
});

it("keeps the cart when the language changes", async () => {
  await fill();
  for (const locale of ["he", "en", "fr"]) {
    await open(locale);
    expect(lines()).toEqual(FILLED);
  }
});

it("never says it is loaded while the stored cart is still missing", async () => {
  await fill();
  await close();
  seen = [];
  await open("fr");
  expect(seen[0]).toBe("false:0");
  expect(seen).toContain("true:3");
  expect(seen).not.toContain("true:0");
});

it("does not overwrite the stored cart before reading it", async () => {
  await fill();
  await close();
  const write = vi.spyOn(Storage.prototype, "setItem");
  await open("he");
  expect(write.mock.calls.map(([, value]) => value)).not.toContain("[]");
  write.mockRestore();
});

it("stays loaded, and saved, after every change", async () => {
  await fill();
  await act(async () => cart.updateQty(second.id, 5));
  await act(async () => cart.removeItem(first.id));
  expect(cart.hydrated).toBe(true);
  expect(stored()).toEqual([{ id: second.id, quantity: 5 }]);
  await act(async () => cart.clearCart());
  expect(cart.hydrated).toBe(true);
  expect(stored()).toEqual([]);
});

it("is empty and not loaded in the server's page", () => {
  renderToString(shop("fr"));
  expect(seen).toEqual(["false:0"]);
});
