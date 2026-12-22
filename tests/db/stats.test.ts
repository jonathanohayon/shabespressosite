import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { adminService as admin } from "@/lib/admin/service";
import { query } from "@/lib/db";
import {
  captureLogs, checkout, confirm, create, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

beforeEach(async () => {
  useFakeEnv();
  captureLogs();
  await query("DELETE FROM orders");
});
afterEach(() => vi.useRealTimers());

type Line = { id: string; price: number; quantity: number };
let n = 0;
/** One stored order. `paid` is the instant of payment. */
async function order(o: {
  created: string; paid?: string; failed?: boolean; attempt?: string;
  lines?: Line[]; shipping?: number; method?: string; locale?: string; country?: string;
}) {
  const { lines = [{ id: "a", price: 100, quantity: 1 }], shipping = 0 } = o;
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const id = `S${(n += 1)}`;
  const items = lines.map((l) => ({ product: { id: l.id, name: `Machine ${l.id}`, price: l.price }, quantity: l.quantity }));
  await query(
    `INSERT INTO orders (id, attempt_id, status, locale, method, country, items, subtotal_agorot,
                         shipping_agorot, total_agorot, created_at, paid_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [id, o.attempt ?? id, o.paid ? "paid" : o.failed ? "failed" : "created", o.locale ?? "fr", o.method ?? "pickup",
      o.country ?? "IL", JSON.stringify(items), subtotal * 100, shipping * 100, (subtotal + shipping) * 100, o.created, o.paid ?? null],
  );
}
const range = (from: string, to: string) => admin.getStats({ preset: "custom", from, to });

it("adds up what was paid, by day of payment in Jerusalem", async () => {
  // Winter: midnight in Jerusalem is 22:00 UTC.
  await order({ created: "2026-12-09T21:00Z", paid: "2026-12-09T21:59:59Z" }); // the 9th
  await order({ created: "2026-12-09T21:00Z", paid: "2026-12-09T22:00:00Z", lines: [{ id: "a", price: 100, quantity: 2 }, { id: "b", price: 990, quantity: 1 }], shipping: 35, method: "home", locale: "he" });
  await order({ created: "2026-12-12T10:00Z", paid: "2026-12-12T21:59:59Z", lines: [{ id: "a", price: 80, quantity: 1 }], shipping: 75, method: "home", country: "FR" });
  await order({ created: "2026-12-12T10:00Z", paid: "2026-12-12T22:00:00Z" }); // the 13th
  await order({ created: "2026-12-11T10:00Z" });

  const { current, previous } = (await range("2026-12-10", "2026-12-12"))!;
  expect(current).toMatchObject({
    from: "2026-12-10", to: "2026-12-12", revenue: 1380, deliveryRevenue: 110, paidOrders: 2, averageBasket: 690,
    perDay: [
      { date: "2026-12-10", revenue: 1225, orders: 1 },
      { date: "2026-12-11", revenue: 0, orders: 0 },
      { date: "2026-12-12", revenue: 155, orders: 1 },
    ],
    // A machine sold at two prices is one row, at what was really paid.
    byProduct: [
      { productId: "b", name: "Machine b", revenue: 990, quantity: 1 },
      { productId: "a", name: "Machine a", revenue: 280, quantity: 3 },
    ],
    byMethod: [{ key: "home", revenue: 1380, orders: 2 }],
    byLocale: [{ key: "he", revenue: 1225, orders: 1 }, { key: "fr", revenue: 155, orders: 1 }],
    byCountry: [{ key: "IL", revenue: 1225, orders: 1 }, { key: "FR", revenue: 155, orders: 1 }],
  });
  expect(previous).toMatchObject({ from: "2026-12-07", to: "2026-12-09", revenue: 100, paidOrders: 1 });
  expect(previous.perDay).toHaveLength(3);
});

it("follows the clock change", async () => {
  // Clocks go forward on 27 March 2026: midnight moves from 22:00 to 21:00 UTC.
  await order({ created: "2026-03-26T10:00Z", paid: "2026-03-26T21:30Z" }); // the 26th
  await order({ created: "2026-03-27T10:00Z", paid: "2026-03-27T21:30Z" }); // the 28th
  const { current } = (await range("2026-03-26", "2026-03-28"))!;
  expect(current.perDay.map((d) => d.orders)).toEqual([1, 0, 1]);
});

it("counts a buyer's attempt once, on the day it started", async () => {
  await order({ attempt: "one", created: "2026-12-10T10:00Z" });
  await order({ attempt: "one", created: "2026-12-10T10:05Z", failed: true });
  await order({ attempt: "one", created: "2026-12-14T10:00Z", paid: "2026-12-14T10:10Z" }); // paid after the range
  await order({ attempt: "two", created: "2026-12-11T10:00Z", failed: true });
  await order({ attempt: "two", created: "2026-12-11T10:10Z" });
  await order({ attempt: "three", created: "2026-12-11T10:00Z" });
  await order({ attempt: "three", created: "2026-12-11T10:01Z" });
  await order({ attempt: "four", created: "2026-12-11T10:00Z" });

  const { current } = (await range("2026-12-10", "2026-12-11"))!;
  expect(current.funnel).toEqual({ attempts: 4, paid: 1, failed: 1, notConfirmed: 2, conversion: 0.25 });
  expect(current.revenue).toBe(0);
  expect((await range("2026-12-14", "2026-12-14"))!.current).toMatchObject({
    revenue: 100, funnel: { attempts: 0, conversion: null },
  });
});

it("is all zeros without orders, and null for a wrong range", async () => {
  const { current } = (await admin.getStats({ preset: "30d" }))!;
  expect(current).toMatchObject({ revenue: 0, paidOrders: 0, averageBasket: null, byProduct: [], byCountry: [] });
  expect(current.perDay).toHaveLength(30);
  expect(await range("2026-12-12", "2026-12-10")).toBeNull();
  expect(await range("nope", "2026-12-10")).toBeNull();
});

it("sees a real checkout today", async () => {
  stubProviders();
  const attempt = { ...checkout(), attemptId: "attempt-1234" };
  await create(attempt);
  const { body } = await create(attempt);
  await confirm(redirectFor(body));
  const { current } = (await admin.getStats({ preset: "today" }))!;
  expect(current).toMatchObject({
    revenue: body.amount, deliveryRevenue: body.shippingCost, paidOrders: 1,
    funnel: { attempts: 1, paid: 1, failed: 0, notConfirmed: 0, conversion: 1 },
  });
});
