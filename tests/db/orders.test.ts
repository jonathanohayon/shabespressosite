import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { POST as cancelRoute } from "@/app/api/admin/orders/[id]/cancel/route";
import { POST as retryRoute } from "@/app/api/admin/orders/[id]/retry/route";
import { adminService as admin } from "@/lib/admin/service";
import { lastSignOut, signOutEverywhere } from "@/lib/admin/sign-out";
import { query } from "@/lib/db";
import { forgetUnpaidCustomers } from "@/lib/orders/store";
import {
  captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

beforeEach(async () => {
  session.open = true;
  useFakeEnv();
  captureLogs();
  await query("DELETE FROM orders");
  await query("DELETE FROM admin_sign_out");
});

async function paid(over: Parameters<typeof stubProviders>[0] = {}) {
  stubProviders(over);
  const { body: order } = await create();
  await confirm(redirectFor(order));
  return order.orderId as string;
}
const refused = () => Response.json({ Success: false });

describe("retry", () => {
  it("sends a refused invoice again, once", async () => {
    const id = await paid({ invoice: refused });
    const calls = stubProviders();
    const both = await Promise.all([1, 2].map(() => admin.retry(id, { what: "invoice" })));
    expect(both).toContainEqual({ ok: true, status: "sent" });
    expect(both).toContainEqual({ ok: false, error: "not_retryable" });
    expect(await admin.retry(id, { what: "invoice" })).toEqual({ ok: false, error: "not_retryable" });
    expect(calls.invoice).toHaveLength(1);
    expect(calls.invoice[0]).toMatchObject({ OrderDetails: { id, billing_email: customer.email } });
    expect(calls.email).toEqual([]);
    expect(await admin.getOrder(id)).toMatchObject({ invoice: "sent", email: "sent" });
  });

  it("asks first when the invoice may exist", async () => {
    const id = await paid({ invoice: () => new Response("<html>") });
    const calls = stubProviders();
    expect(await admin.retry(id, { what: "invoice" })).toEqual({ ok: false, error: "confirmation_required" });
    expect(calls.invoice).toEqual([]);
    expect(await admin.retry(id, { what: "invoice", confirmedNotSent: true })).toEqual({ ok: true, status: "sent" });
  });

  it("treats a server that stopped halfway as unknown, after 5 minutes", async () => {
    const id = await paid();
    const pendingFor = (time: string) =>
      query(`UPDATE orders SET invoice = 'pending', invoice_at = now() - $2::interval WHERE id = $1`, [id, time]);
    await pendingFor("4 minutes");
    expect(await admin.retry(id, { what: "invoice", confirmedNotSent: true })).toEqual({ ok: false, error: "not_retryable" });
    await pendingFor("6 minutes");
    expect(await admin.getOrder(id)).toMatchObject({ invoice: "unknown" });
    expect((await admin.listOrders({ needsAttention: true })).orders.map((o) => o.id)).toEqual([id]);
    expect(await admin.retry(id, { what: "invoice" })).toEqual({ ok: false, error: "confirmation_required" });
  });

  it("sends only the customer's e-mail again, with the same key", async () => {
    const id = await paid({ email: () => Response.json({ statusCode: 422, name: "x", message: "no" }, { status: 422 }) });
    const calls = stubProviders();
    expect(await admin.retry(id, { what: "email" })).toEqual({ ok: true, status: "sent" });
    expect(calls.email.map(({ to, key }) => [to, key])).toEqual([[customer.email, `order/customer/${id}`]]);
    expect(calls.invoice).toEqual([]);
  });

  it("can confirm again once Resend's test sender is replaced", async () => {
    const message = "You can only send testing emails to your own email address";
    const id = await paid({ email: () => Response.json({ statusCode: 403, name: "validation_error", message }, { status: 403 }) });
    expect(await admin.getOrder(id)).toMatchObject({ email: "failed" });
    expect((await admin.listOrders({ needsAttention: true })).orders.map((o) => o.id)).toEqual([id]);
    stubProviders();
    expect(await admin.retry(id, { what: "email" })).toEqual({ ok: true, status: "sent" });
  });

  it("refuses an order that is unknown or not paid", async () => {
    stubProviders();
    const { body: order } = await create();
    expect(await admin.retry(order.orderId, { what: "invoice" })).toEqual({ ok: false, error: "not_paid" });
    expect(await admin.retry("nope", { what: "invoice" })).toEqual({ ok: false, error: "not_found" });
  });

  it("goes through the guarded route", async () => {
    const id = await paid({ invoice: () => new Response("<html>") });
    const calls = stubProviders();
    const ask = async (body: unknown, orderId = id) => {
      const res = await retryRoute(
        new NextRequest("https://shop.test/x", {
          method: "POST",
          headers: { origin: "https://shop.test", host: "shop.test" },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: orderId }) },
      );
      return res.status;
    };
    session.open = false;
    expect(await ask({ what: "invoice", confirmedNotSent: true })).toBe(401);
    session.open = true;
    expect(await ask({ what: "customer" })).toBe(400);
    expect(await ask({ what: "invoice" }, "nope")).toBe(404);
    expect(await ask({ what: "invoice", confirmedNotSent: "yes" })).toBe(409);
    expect(calls.invoice).toEqual([]);
    expect(await ask({ what: "invoice", confirmedNotSent: true })).toBe(200);
    expect(calls.invoice).toHaveLength(1);
  });
});

describe("reading", () => {
  it("shows an order as it was priced", async () => {
    stubProviders();
    const { body: order } = await create(checkout({ shipping: { method: "pickup", city: "Ashdod" } }));
    expect(await admin.getOrder(order.orderId)).toMatchObject({
      status: "created", customerName: "Dana Testfield", method: "pickup", pickupCity: "Ashdod",
      total: order.amount, subtotal: order.amount, shippingCost: 0, country: "IL", paidAt: null,
      items: [{ quantity: 2, unitPrice: order.amount / 2 }],
    });
    expect(await admin.getOrder("nope")).toBeNull();
  });

  it("pages through every order once, newest first, equal times included", async () => {
    await query(`
      INSERT INTO orders (id, attempt_id, locale, method, country, items, subtotal_agorot, shipping_agorot, total_agorot, created_at)
      SELECT 'T' || lpad(n::text, 3, '0'), 'a', 'fr', 'home', 'IL', '[]', 100, 0, 100, now() - (n / 3) * interval '1 hour'
        FROM generate_series(1, 45) n`);
    const seen: { id: string; createdAt: string }[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await admin.listOrders({ cursor });
      seen.push(...page.orders);
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor);
    expect(pages).toBe(3);
    expect(new Set(seen.map((o) => o.id)).size).toBe(45);
    expect(seen.map((o) => o.createdAt)).toEqual(seen.map((o) => o.createdAt).sort().reverse());
    expect((await admin.listOrders({ status: "paid" })).orders).toEqual([]);
  });
});

it("forgets unpaid customers, and only them", async () => {
  const paidId = await paid();
  stubProviders();
  const ids = [];
  for (const age of ["29 days", "31 days"]) {
    const { body: order } = await create();
    ids.push(order.orderId);
    await query(
      "UPDATE orders SET created_at = now() - $2::interval, reported_at = now() - interval '8 days' WHERE id = $1",
      [order.orderId, age],
    );
  }
  await query("UPDATE orders SET created_at = now() - interval '90 days' WHERE id = $1", [paidId]);

  expect(await forgetUnpaidCustomers()).toEqual({ count: 1, unlisted: 0 });
  expect(await forgetUnpaidCustomers()).toEqual({ count: 0, unlisted: 0 });
  const [recent, old, kept] = await Promise.all([...ids, paidId].map((id) => admin.getOrder(id)));
  expect(recent!.customer).not.toBeNull();
  expect(kept!.customer).not.toBeNull();
  expect(old).toMatchObject({ customer: null, customerName: null, country: "IL", status: "created" });
  const [row] = await query("SELECT * FROM orders WHERE id = $1", [ids[1]]);
  for (const detail of Object.values(customer)) expect(JSON.stringify(row)).not.toContain(detail);
});

it("remembers the last sign-out", async () => {
  expect(await lastSignOut()).toBe(0);
  await signOutEverywhere(2_000_000_000_000);
  await signOutEverywhere(1_000);
  expect(await lastSignOut()).toBe(2_000_000_000_000);
});

describe("a cancelled order", () => {
  const revenue = async () => (await admin.getStats({ preset: "today" }))!.current;

  it("leaves revenue but stays paid and visible, and can be restored", async () => {
    const id = await paid({ invoice: refused });
    await paid();
    const before = await revenue();
    const calls = stubProviders();

    const first = await admin.setCancelled(id, true);
    expect(first).toEqual({ ok: true, cancelledAt: expect.any(String) });
    expect(await admin.setCancelled(id, true)).toEqual(first); // twice is harmless
    expect(await admin.getOrder(id)).toMatchObject({ status: "paid", cancelledAt: expect.any(String), invoice: "failed" });
    expect((await admin.listOrders({ status: "paid" })).orders.map((o) => o.id)).toContain(id);
    expect((await admin.listOrders({ needsAttention: true })).orders).toEqual([]);
    expect(await admin.retry(id, { what: "invoice" })).toEqual({ ok: false, error: "not_retryable" });
    expect(await revenue()).toMatchObject({ revenue: before.revenue / 2, paidOrders: 1, funnel: { paid: 2 } });

    expect(await admin.setCancelled(id, false)).toEqual({ ok: true, cancelledAt: null });
    expect(await revenue()).toEqual(before);
    expect((await admin.listOrders({ needsAttention: true })).orders.map((o) => o.id)).toEqual([id]);
    // Hyp, Yeshinvoice and the buyer hear nothing.
    expect(calls).toEqual({ sign: [], verify: [], cancel: [], refund: [], invoice: [], hypInvoice: [], email: [] });

    const history = await admin.listAudit(`order:${id}`);
    expect(history.map(({ field, oldValue, newValue }) => [field, oldValue, newValue])).toEqual([
      ["cancelled", true, false],
      ["cancelled", false, true],
    ]);
  });

  it("is recorded once when two clicks arrive together", async () => {
    const id = await paid();
    await Promise.all([admin.setCancelled(id, true), admin.setCancelled(id, true)]);
    expect(await admin.listAudit(`order:${id}`)).toHaveLength(1);
  });

  it("goes through the route, for a signed-in admin only", async () => {
    const id = await paid();
    const { body: unpaid } = await create();
    const send = async (order: string, body: unknown, origin = "https://shop.test") => {
      const req = new NextRequest("https://shop.test/x", {
        method: "POST",
        headers: { origin, host: "shop.test" },
        body: JSON.stringify(body),
      });
      const res = await cancelRoute(req, { params: Promise.resolve({ id: order }) });
      return [res.status, await res.json()];
    };
    session.open = false;
    expect((await send(id, { cancelled: true }))[0]).toBe(401);
    session.open = true;
    expect((await send(id, { cancelled: true }, "https://evil.test"))[0]).toBe(403);
    for (const body of [null, {}, { cancelled: "true" }]) expect((await send(id, body))[0]).toBe(400);
    expect(await send("nope", { cancelled: true })).toEqual([404, { ok: false, error: "not_found" }]);
    expect(await send(unpaid.orderId, { cancelled: true })).toEqual([409, { ok: false, error: "not_paid" }]);
    expect(await admin.getOrder(id)).toMatchObject({ cancelledAt: null });
    expect(await send(id, { cancelled: true })).toEqual([200, { ok: true, cancelledAt: expect.any(String) }]);
  });
});

it("numbers the orders one after the other, however they are paid", async () => {
  stubProviders();
  const ids = (await Promise.all([1, 2, 3].map(() => create()))).map(({ body }) => body.orderId as string);
  const numbers = ids.map((id) => Number(/^SB(\d{4,})$/.exec(id)?.[1])).sort((a, b) => a - b);
  expect(numbers[0]).toBeGreaterThanOrEqual(1001);
  expect(numbers).toEqual([0, 1, 2].map((i) => numbers[0] + i));
});
