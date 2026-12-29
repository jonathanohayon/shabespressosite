import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { POST as handoverRoute } from "@/app/api/admin/orders/[id]/handover/route";
import { adminService as admin } from "@/lib/admin/service";
import { query } from "@/lib/db";
import { captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv } from "../unit/payment/helpers";

beforeEach(async () => {
  session.open = true;
  useFakeEnv();
  captureLogs();
  await query("DELETE FROM orders");
  await query("DELETE FROM admin_sign_out");
});

async function paid(method: "home" | "pickup" = "home") {
  stubProviders();
  const { body: order } = await create({
    ...checkout(),
    shipping: method === "home" ? { method, country: "IL" } : { method, city: "Ashdod" },
  });
  await confirm(redirectFor(order));
  return order.orderId as string;
}
const toPrepare = async () => (await admin.listOrders({ toPrepare: true })).orders.map((o) => o.id);

it("tells the buyer once that the order has left, with the tracking number", async () => {
  const id = await paid();
  const { body: unpaid } = await create();
  expect(await toPrepare()).toEqual([id]);
  const calls = stubProviders();
  const request = { done: true, tracking: "RR1<b>", notify: true } as const;
  const both = await Promise.all([admin.handOver(id, request), admin.handOver(id, request)]);
  expect(both).toContainEqual({ ok: true, notice: "sent" });
  expect(both).toContainEqual({ ok: false, error: "already_done" });
  expect(calls.email).toHaveLength(1);
  expect(calls.email[0]).toMatchObject({ to: customer.email, subject: expect.stringContaining("en route") });
  expect(calls.email[0].html).toContain("RR1&lt;b&gt;");
  expect(calls.invoice).toEqual([]);
  expect(await admin.getOrder(id)).toMatchObject({ handedAt: expect.any(String), tracking: "RR1<b>", notice: "sent" });
  expect(await toPrepare()).toEqual([]);
  expect(await admin.handOver(unpaid.orderId, request)).toEqual({ ok: false, error: "not_paid" });
});

it("says that a pickup is ready, can be undone, and then writes again", async () => {
  const id = await paid("pickup");
  const calls = stubProviders();
  await admin.handOver(id, { done: true, tracking: "ignored", notify: true });
  expect(calls.email[0]).toMatchObject({ subject: expect.stringContaining("vous attend") });
  expect(await admin.getOrder(id)).toMatchObject({ tracking: null });
  expect(await admin.handOver(id, { done: false })).toEqual({ ok: true, notice: "not_due" });
  expect(await toPrepare()).toEqual([id]);
  await admin.handOver(id, { done: true, tracking: null, notify: true });
  expect(calls.email).toHaveLength(2);
  expect(calls.email[0].key).not.toBe(calls.email[1].key);
  expect((await admin.listAudit(`order:${id}`)).map(({ field, newValue }) => [field, newValue])).toEqual([
    ["handed", true], ["handed", false], ["handed", true],
  ]);
});

it("sends nothing when the owner chose so, and sends again what failed", async () => {
  const quiet = await paid();
  let calls = stubProviders();
  expect(await admin.handOver(quiet, { done: true, tracking: null, notify: false })).toEqual({ ok: true, notice: "skipped" });
  expect(await admin.retry(quiet, { what: "notice" })).toEqual({ ok: false, error: "not_retryable" });
  expect(calls.email).toEqual([]);

  const id = await paid();
  stubProviders({ email: () => Response.json({ name: "validation_error", message: "no", statusCode: 422 }, { status: 422 }) });
  expect(await admin.handOver(id, { done: true, tracking: "RR2", notify: true })).toEqual({ ok: true, notice: "failed" });
  expect((await admin.listOrders({ needsAttention: true })).orders.map((o) => o.id)).toEqual([id]);
  calls = stubProviders();
  expect(await admin.retry(id, { what: "notice" })).toEqual({ ok: true, status: "sent" });
  expect(calls.email[0].html).toContain("RR2");
});

it("leaves out cancelled orders, and answers only a signed-in admin", async () => {
  const id = await paid();
  const send = async (body: unknown, order = id) => {
    const req = new NextRequest("https://shop.test/x", {
      method: "POST", headers: { origin: "https://shop.test", host: "shop.test" }, body: JSON.stringify(body),
    });
    return (await handoverRoute(req, { params: Promise.resolve({ id: order }) })).status;
  };
  session.open = false;
  expect(await send({ done: true, notify: false })).toBe(401);
  session.open = true;
  for (const body of [null, {}, { done: true }, { done: true, notify: true, tracking: 5 }, { done: true, notify: true, tracking: "a\nb" }]) {
    expect(await send(body)).toBe(400);
  }
  expect(await send({ done: true, notify: false }, "nope")).toBe(404);
  await admin.setCancelled(id, true);
  expect(await toPrepare()).toEqual([]);
  expect(await send({ done: true, notify: true })).toBe(409);
  await admin.setCancelled(id, false);
  expect(await send({ done: true, notify: false, tracking: " " })).toBe(200);
});
