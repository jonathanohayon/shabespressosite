import { describe, expect, it } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { axisTicks } from "@/components/admin/format";
import { priceTimeline } from "@/components/admin/price-timeline";
import { products } from "@/lib/products";
import { config } from "@/proxy";

const soprano = products[0];
const sale = (startsOn: string | null, endsOn: string | null) => ({
  price: 300,
  sale: { price: 250, startsOn, endsOn },
  available: true,
  deliveryAbroad: null, deliveryAbroadUsd: null, customs: false,
});

describe("price timeline", () => {
  it("lists today, the start and the day after the end of a sale", () => {
    expect(priceTimeline(soprano, sale("2026-12-25", "2026-12-31"), "2026-12-22")).toEqual([
      { from: "2026-12-22", price: 300, struck: null },
      { from: "2026-12-25", price: 250, struck: 300 },
      { from: "2027-01-01", price: 300, struck: null },
    ]);
  });

  it("has one entry for a sale without dates, and ignores a finished one", () => {
    expect(priceTimeline(soprano, sale(null, null), "2026-12-22")).toEqual([
      { from: "2026-12-22", price: 250, struck: 300 },
    ]);
    expect(priceTimeline(soprano, sale("2026-12-01", "2026-12-21"), "2026-12-22")).toEqual([
      { from: "2026-12-22", price: 300, struck: null },
    ]);
  });
});

describe("axis", () => {
  it.each([
    [0, [0, 1]],
    [1, [0, 1]],
    [6, [0, 2, 4, 6]],
    [4090, [0, 2000, 4000, 6000]],
  ])("rounds the steps for %s", (max, ticks) => {
    expect(axisTicks(max)).toEqual(ticks);
  });
});

describe("locale proxy", () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
  it("leaves the admin alone, and nothing else", () => {
    expect(matches("/admin")).toBe(false);
    expect(matches("/admin/login")).toBe(false);
    expect(matches("/administration")).toBe(true);
    expect(matches("/fr/products")).toBe(true);
  });
});
