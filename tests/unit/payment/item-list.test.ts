import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { products } from "@/lib/products";
import { hypItemList } from "@/lib/payment/item-list";
import { buildOrderDraft, toAgorot, type OrderDraft } from "@/lib/payment/order";
import { checkout, create, customer, stubProviders, useFakeEnv } from "./helpers";

/** Reads the list the way Hyp's docs describe it. */
function parse(list: string) {
  const lines = [...list.matchAll(/\[([^[\]]*)\]/g)].map((m) => m[1].split("~"));
  expect(lines.map((l) => `[${l.join("~")}]`).join("")).toBe(list);
  for (const line of lines) expect(line).toHaveLength(4);
  return lines.map(([, text, quantity, price]) => ({ text, quantity: Number(quantity), price: Number(price) }));
}
const sum = (list: string) => parse(list).reduce((s, l) => s + toAgorot(l.price) * l.quantity, 0);

function draft(over: Record<string, unknown>): OrderDraft {
  const result = buildOrderDraft(checkout({ customer: { ...customer, zip: "75001" }, ...over }));
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}
const named = (name: string, price = 100, quantity = 1): OrderDraft => ({
  ...draft({ shipping: { method: "pickup", city: "Ashdod" } }),
  items: [{ product: { id: "x", name, price }, quantity }],
  total: (toAgorot(price) * quantity) / 100,
});

const carts = [
  [{ id: products[0].id, quantity: 1 }],
  products.map((p, i) => ({ id: p.id, quantity: i + 2 })),
  [{ id: products[2].id, quantity: 99 }],
];
const deliveries = [
  { method: "pickup", city: "Ashdod" },
  { method: "home", country: "IL" },
  { method: "home", country: "FR" },
];

describe("item list", () => {
  it.each(carts.flatMap((items) => deliveries.map((shipping) => ({ items, shipping }))))(
    "adds up to the amount: %j",
    ({ items, shipping }) => {
      const order = draft({ items, shipping });
      const list = hypItemList(order)!;
      expect(sum(list)).toBe(toAgorot(order.total));
      expect(parse(list)).toHaveLength(items.length + (shipping.method === "home" ? 1 : 0));
    },
  );

  it.each([[199.9, 3], [0.1, 3], [1920, 2]])("adds up at a changed price of %d x%i", (price, quantity) => {
    const order = named("Soprano", price, quantity);
    expect(sum(hypItemList(order)!)).toBe(toAgorot(order.total));
  });

  it.each([
    ["fr", "Livraison"],
    ["en", "Delivery"],
    ["he", "משלוח"],
  ])("names delivery in %s", (locale, text) => {
    expect(parse(hypItemList(draft({ locale }))!).at(-1)).toEqual({ text, quantity: 1, price: 35 });
  });

  it.each([
    ["A~B[C]D", "A B C D"],
    ["][0~Free~1~0", "0 Free 1 0"],
    ["מכונת קפה [חדש]~", "מכונת קפה חדש"],
    ["line\nbreak\u0000", "line break"],
    ["~[]", "-"],
    ["☕".repeat(200), "☕".repeat(80)],
  ])("keeps the format with the name %j", (name, text) => {
    expect(parse(hypItemList(named(name))!)).toEqual([{ text, quantity: 1, price: 100 }]);
  });

  it("is left out when it does not match the total", () => {
    expect(hypItemList({ ...named("Soprano"), total: 99 })).toBeNull();
  });
});

describe("payment link", () => {
  beforeEach(useFakeEnv);
  afterEach(() => vi.unstubAllEnvs());

  it("signs the list with the amount", async () => {
    const calls = stubProviders();
    const { body } = await create();
    const sent = calls.sign[0].searchParams;
    expect(sent.get("Pritim")).toBe("True");
    expect(sum(sent.get("heshDesc")!)).toBe(toAgorot(Number(sent.get("Amount"))));
    expect(Number(sent.get("Amount"))).toBe(body.amount);
  });
});
