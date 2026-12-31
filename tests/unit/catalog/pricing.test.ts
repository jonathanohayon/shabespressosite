import { describe, expect, it } from "vitest";
import { getPublicCatalog, getSellableProduct, listCatalog } from "@/lib/catalog";
import { addDays, isShopDate, shopDate } from "@/lib/catalog/dates";
import { NO_OVERRIDE, overrideErrors, toSellable } from "@/lib/catalog/pricing";
import { seedOverride } from "@/lib/catalog/seed";
import type { ProductOverride, Sale } from "@/lib/catalog/types";
import { products } from "@/lib/products";

const base = { ...products[0], price: 300, originalPrice: 300 };
const withSale = (sale: Partial<Sale>, over: Partial<ProductOverride> = {}): ProductOverride => ({
  ...NO_OVERRIDE,
  ...over,
  sale: { price: 200, startsOn: null, endsOn: null, ...sale },
});
const priceAt = (override: ProductOverride, at: string) => toSellable(base, override, new Date(at)).price;

describe("sale window, in Jerusalem days", () => {
  // Winter time: UTC+2.
  const winter = withSale({ startsOn: "2026-12-10", endsOn: "2026-12-12" });
  it.each([
    ["the second before it starts", "2026-12-09T21:59:59Z", 300],
    ["midnight of the first day", "2026-12-09T22:00:00Z", 200],
    ["during", "2026-12-11T12:00:00Z", 200],
    ["the last second of the last day", "2026-12-12T21:59:59Z", 200],
    ["midnight after the last day", "2026-12-12T22:00:00Z", 300],
  ])("%s", (_, at, price) => expect(priceAt(winter, at)).toBe(price));

  // Israel moves to UTC+3 on 27 March 2026 and back to UTC+2 on 25 October 2026.
  it.each([
    ["2026-03-27", "2026-03-26T21:59:59Z", 300],
    ["2026-03-27", "2026-03-26T22:00:00Z", 200],
    ["2026-03-27", "2026-03-27T20:59:59Z", 200],
    ["2026-03-27", "2026-03-27T21:00:00Z", 300],
    ["2026-10-25", "2026-10-24T20:59:59Z", 300],
    ["2026-10-25", "2026-10-24T21:00:00Z", 200],
    ["2026-10-25", "2026-10-25T21:59:59Z", 200],
    ["2026-10-25", "2026-10-25T22:00:00Z", 300],
  ])("one-day sale on the clock-change day %s at %s", (day, at, price) => {
    expect(priceAt(withSale({ startsOn: day, endsOn: day }), at)).toBe(price);
  });

  it("has no limit on a side without a date", () => {
    expect(priceAt(withSale({}), "2030-01-01T00:00:00Z")).toBe(200);
    expect(priceAt(withSale({ endsOn: "2026-12-12" }), "2020-01-01T00:00:00Z")).toBe(200);
    expect(priceAt(withSale({ startsOn: "2026-12-12" }), "2020-01-01T00:00:00Z")).toBe(300);
  });
});

describe("effective price", () => {
  const now = new Date("2026-12-11T12:00:00Z");

  it("strikes through the regular price during a sale", () => {
    expect(toSellable(base, withSale({ endsOn: "2026-12-12" }, { price: 250 }), now)).toMatchObject({
      price: 200, regularPrice: 250, originalPrice: 250, sale: { endsOn: "2026-12-12" },
    });
  });

  it("never lets a stale sale raise the price", () => {
    expect(toSellable(base, withSale({}, { price: 150 }), now)).toMatchObject({ price: 150, sale: null });
  });

  it.each([200, 400])("strikes nothing through without a sale, price changed to %i", (price) => {
    const discounted = { ...base, originalPrice: 350 };
    expect(toSellable(discounted, { ...NO_OVERRIDE, price }, now)).toMatchObject({
      price, originalPrice: price, sale: null,
    });
  });
});

describe("override guards", () => {
  it.each([0, -1, 1.5, 100_000, Number.NaN])("refuses the price %s", (price) => {
    expect(overrideErrors(base, { ...NO_OVERRIDE, price })).toContain("invalid_price");
    expect(overrideErrors(base, withSale({ price }))).toContain("invalid_sale_price");
  });

  it("compares the sale with the new price, or the base price without one", () => {
    expect(overrideErrors(base, withSale({ price: 300 }))).toEqual(["sale_not_below_price"]);
    expect(overrideErrors(base, withSale({ price: 200 }, { price: 200 }))).toEqual(["sale_not_below_price"]);
    expect(overrideErrors(base, withSale({ price: 350 }, { price: 400 }))).toEqual([]);
  });

  it.each([
    [{ startsOn: "2026-12-12", endsOn: "2026-12-11" }],
    [{ startsOn: "2026-02-30" }],
    [{ endsOn: "12/12/2026" }],
  ])("refuses the dates %j", (dates) => {
    expect(overrideErrors(base, withSale(dates))).toEqual(["invalid_sale_dates"]);
  });
});

it("handles calendar days", () => {
  expect(shopDate(new Date("2026-12-31T22:00:00Z"))).toBe("2027-01-01");
  expect(addDays("2026-03-26", 2)).toBe("2026-03-28");
  expect(isShopDate("2028-02-29")).toBe(true);
  expect(isShopDate("2026-02-29")).toBe(false);
});

it("starts with exactly the prices the shop shows today", async () => {
  const listed = await listCatalog();
  expect(listed.map((p) => [p.id, p.price, p.originalPrice])).toEqual(
    products.map((p) => [p.id, p.price, p.originalPrice]),
  );
  expect(listed.map((p) => [p.name, p.price, p.regularPrice, p.available])).toEqual([
    ["Soprano Shabespresso", 295, 295, true],
    ["Tenor Shabespresso", 990, 990, true],
    ["Baryton Shabespresso", 1920, 2400, true],
    ["Lot de 3 verres Soprano", 66, 66, true],
    ["Adaptateur capsules Nespresso", 33, 33, true],
  ]);
  for (const p of products) expect(overrideErrors(p, seedOverride(p.id))).toEqual([]);
  expect(await getSellableProduct(products[0].slug)).toEqual(listed[0]);
  expect(await getSellableProduct("nope")).toBeNull();
  const open = await getPublicCatalog();
  expect(open.delivery).toEqual({ israel: 35, international: 75 });
  expect(open.pickupPoints.map((p) => p.id)).toEqual(["Jerusalem", "Ashdod", "Netanya"]);
});
