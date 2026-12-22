import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => ({ openedAt: Date.now(), expiresAt: Date.now() + 1000 }),
}));

import { POST as captureRoute } from "@/app/api/paypal/capture/route";
import { POST as createRoute } from "@/app/api/paypal/create-order/route";
import { POST as webhookRoute } from "@/app/api/paypal/webhook/route";
import { POST as settleRoute } from "@/app/api/admin/orders/[id]/second-payment/route";
import { GET as getCatalog } from "@/app/api/catalog/route";
import { adminService } from "@/lib/admin/service";
import { query } from "@/lib/db";
import { runHourlyJobs } from "@/lib/orders/hourly";
import {
  captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

const KEYS = {
  PAYPAL_CLIENT_ID: "fake-paypal-id",
  PAYPAL_CLIENT_SECRET: "fake-paypal-secret",
  PAYPAL_WEBHOOK_ID: "fake-webhook-id",
  PAYPAL_ENV: "sandbox",
};

type Unit = { custom_id: string; amount: { currency_code: string; value: string } };
type Kept = { status: string; unit: Unit; captures: { id: string; status: string; amount?: unknown }[]; sent: unknown };

/** PayPal, reduced to what the documentation says of each call. */
function stubPayPal() {
  const providers = stubProviders();
  const others = globalThis.fetch;
  const orders = new Map<string, Kept>();
  const paypal = {
    ...providers,
    orders,
    captureCalls: 0,
    refundCalls: 0,
    /** What the next refunds do. */
    refundMode: "COMPLETED" as string,
    unreadableOrder: "",
    /** What the next captures do. */
    mode: "COMPLETED" as string,
    readable: true,
    authentic: true,
    webhookBody: "",
    approve: (id: string) => void (orders.get(id)!.status = "APPROVED"),
    setCapture: (id: string, over: object) => void Object.assign(orders.get(id)!.captures[0], over),
  };
  const refused = (issue: string) => Response.json({ name: "UNPROCESSABLE_ENTITY", details: [{ issue }] }, { status: 422 });
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (!url.hostname.includes("paypal")) return others(input, init);
    expect(url.origin).toBe("https://api-m.sandbox.paypal.com");
    if (url.pathname === "/v1/oauth2/token") return Response.json({ access_token: "fake-token", expires_in: 3600 });
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fake-token");
    if (url.pathname.startsWith("/v1/notifications")) {
      paypal.webhookBody = String(init?.body);
      return Response.json({ verification_status: paypal.authentic ? "SUCCESS" : "FAILURE" });
    }
    const [, captureId, refund] = /^\/v2\/payments\/captures\/(\w+)(\/refund)?$/.exec(url.pathname) ?? [];
    if (captureId) {
      const kept = [...orders.values()].flatMap((order) => order.captures).find(({ id }) => id === captureId);
      if (!paypal.readable || !kept) return new Response("", { status: kept ? 503 : 404 });
      if (!refund) return Response.json({ id: captureId, status: kept.status });
      paypal.refundCalls += 1;
      if (paypal.refundMode === "silent") throw new Error("no answer");
      if (paypal.refundMode === "PENDING") return Response.json({ id: "REFUND01", status: "PENDING" }, { status: 201 });
      if (paypal.refundMode === "TRANSACTION_DISPUTED") return refused(paypal.refundMode);
      kept.status = "REFUNDED";
      if (paypal.refundMode === "lost") throw new Error("no answer");
      return Response.json({ id: "REFUND01", status: "COMPLETED" }, { status: 201 });
    }
    const [, id, action] = /^\/v2\/checkout\/orders(?:\/(\w+))?(?:\/(capture))?$/.exec(url.pathname)!;
    if (!id) {
      const sent = JSON.parse(String(init?.body));
      const newId = `FAKEORDER${String(orders.size + 1).padStart(4, "0")}${Math.random().toString(36).slice(2, 6)}`;
      orders.set(newId, { status: "CREATED", unit: sent.purchase_units[0], captures: [], sent });
      return Response.json({ id: newId, status: "CREATED" }, { status: 201 });
    }
    const order = orders.get(id);
    if (!order) return Response.json({ name: "RESOURCE_NOT_FOUND" }, { status: 404 });
    if (!action) {
      if (!paypal.readable || id === paypal.unreadableOrder) return new Response("", { status: 503 });
      const { custom_id } = order.unit;
      return Response.json({ id, status: order.status, purchase_units: [{ custom_id, payments: { captures: order.captures } }] });
    }
    paypal.captureCalls += 1;
    if (order.status === "COMPLETED") return refused("ORDER_ALREADY_CAPTURED");
    if (order.status !== "APPROVED") return refused("ORDER_NOT_APPROVED");
    if (paypal.mode === "INSTRUMENT_DECLINED") return refused(paypal.mode);
    if (paypal.mode === "silent") throw new Error("no answer");
    const lost = paypal.mode === "lost";
    order.status = "COMPLETED";
    order.captures.push({ id: `CAPTURE${id}`, status: lost ? "COMPLETED" : paypal.mode, amount: order.unit.amount });
    if (lost) throw new Error("no answer");
    return Response.json({ id, status: "COMPLETED" }, { status: 201 });
  });
  return paypal;
}

const post = (body: unknown, headers?: Record<string, string>) =>
  new Request("http://shop.test/api", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
const answer = async (res: Response) => ({ status: res.status, body: await res.json() });
let attempts = 0;
const newAttempt = () => `attempt-paypal-${++attempts}`;
const open = async (over: Record<string, unknown> = {}) => answer(await createRoute(post(checkout(over))));
const capture = async (paypalOrderId: unknown) => answer(await captureRoute(post({ paypalOrderId })));
const notify = (type: string, orderId: string, id = "CAPTUREID01") =>
  webhookRoute(post(
    `{"event_type":"${type}",  "resource":{"id":"${id}","supplementary_data":{"related_ids":{"order_id":"${orderId}"}}}}`,
    Object.fromEntries(["auth-algo", "cert-url", "transmission-id", "transmission-sig", "transmission-time"].map((h) => [`paypal-${h}`, "x"])),
  ));
/** Only a link names the payment here, as for a refund. */
const notifyRefund = (captureId: string) =>
  webhookRoute(post(
    { event_type: "PAYMENT.CAPTURE.REFUNDED", resource: { id: "REFUND01", links: [{ rel: "self", href: "https://x/v2/payments/refunds/REFUND01" }, { rel: "up", href: `https://x/v2/payments/captures/${captureId}` }] } },
    Object.fromEntries(["auth-algo", "cert-url", "transmission-id", "transmission-sig", "transmission-time"].map((h) => [`paypal-${h}`, "x"])),
  ));
const adminPost = (body: unknown) =>
  new NextRequest("https://shop.test/x", {
    method: "POST", headers: { origin: "https://shop.test", host: "shop.test" }, body: JSON.stringify(body),
  });
const ordersOf = (attemptId: string) =>
  query<{ id: string; status: string }>("SELECT id, status FROM orders WHERE attempt_id = $1 ORDER BY created_at", [attemptId]);

let logs: string[];
let paypal: ReturnType<typeof stubPayPal>;
beforeEach(async () => {
  useFakeEnv();
  for (const [name, value] of Object.entries(KEYS)) vi.stubEnv(name, value);
  logs = captureLogs();
  paypal = stubPayPal();
  await query("DELETE FROM shop_history");
});
afterEach(() => {
  const written = logs.join("\n");
  for (const secret of ["fake-paypal-secret", "fake-token", "fake-webhook-id", ...Object.values(customer)]) {
    expect(written).not.toContain(secret);
  }
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("opening a PayPal payment", () => {
  it("prices the order on the server and tells PayPal nothing about the buyer", async () => {
    const { status, body } = await open({ attemptId: newAttempt(), total: 1 });
    expect(status).toBe(200);
    expect(body).toEqual({
      paypalOrderId: expect.any(String), orderId: expect.stringMatching(/^SB/), currency: "ILS",
      amount: body.subtotal + 35, subtotal: expect.any(Number), shippingCost: 35,
    });
    const { sent } = paypal.orders.get(body.paypalOrderId)!;
    expect(sent).toMatchObject({
      intent: "CAPTURE",
      purchase_units: [{
        custom_id: body.orderId,
        amount: { currency_code: "ILS", value: body.amount.toFixed(2), breakdown: { shipping: { value: "35.00" } } },
      }],
      payment_source: { paypal: { experience_context: { shipping_preference: "NO_SHIPPING" } } },
    });
    for (const detail of Object.values(customer)) expect(JSON.stringify(sent)).not.toContain(detail);
  });

  it("refuses what a card payment refuses", async () => {
    expect(await open({ items: [] })).toEqual({ status: 400, body: { error: "invalid_items" } });
    expect(await open({ expectedTotal: 1 })).toMatchObject({ status: 409, body: { error: "price_changed" } });
    expect(paypal.orders.size).toBe(0);
  });

  it("is not offered while a variable is missing", async () => {
    expect((await (await getCatalog()).json()).paypalClientId).toBe("fake-paypal-id");
    for (const name of Object.keys(KEYS)) {
      vi.stubEnv(name, "");
      expect((await (await getCatalog()).json()).paypalClientId).toBeNull();
      expect(await open()).toEqual({ status: 502, body: { error: "payment_unavailable" } });
      vi.stubEnv(name, KEYS[name as keyof typeof KEYS]);
    }
    // Play money must never buy anything on the real site.
    vi.stubEnv("RAILWAY_PUBLIC_DOMAIN", "shop.example.test");
    expect((await (await getCatalog()).json()).paypalClientId).toBeNull();
    expect(await open()).toEqual({ status: 502, body: { error: "payment_unavailable" } });
    expect(await capture("FAKEORDER0001")).toEqual({ status: 402, body: { ok: false, error: "not_completed" } });
    vi.stubEnv("PAYPAL_ENV", "live");
    expect((await (await getCatalog()).json()).paypalClientId).toBe("fake-paypal-id");
    vi.stubEnv("PAYPAL_ENV", "production");
    expect((await (await getCatalog()).json()).paypalClientId).toBeNull();
  });

  it("uses the order of the card page when nothing changed, and a new one otherwise", async () => {
    const attemptId = newAttempt();
    const card = await create(checkout({ attemptId }));
    const first = await open({ attemptId });
    expect(first.body.orderId).toBe(card.body.orderId);
    expect((await open({ attemptId })).body).toEqual(first.body);
    expect(await ordersOf(attemptId)).toHaveLength(1);

    const changed = await open({ attemptId, customer: { ...customer, phone: "+972 50 111 1111" } });
    expect(changed.body.orderId).not.toBe(card.body.orderId);
    expect((await open({ attemptId: newAttempt() })).body.orderId).not.toBe(card.body.orderId);
    expect(await ordersOf(attemptId)).toHaveLength(2);
  });

  it("gives two clicks at once the same payment", async () => {
    const attemptId = newAttempt();
    // Without open connections, the first request ends before the others start.
    await Promise.all(Array.from({ length: 5 }, () => query("SELECT pg_sleep(0.05)")));
    const all = await Promise.all(Array.from({ length: 8 }, () => open({ attemptId })));
    for (const { body } of all) expect(body).toEqual(all[0].body);
    expect(await ordersOf(attemptId)).toHaveLength(1);
  });

  it("refuses an attempt already paid, until that order is refunded", async () => {
    const attemptId = newAttempt();
    const card = await create(checkout({ attemptId }));
    expect((await confirm(redirectFor(card.body))).body.ok).toBe(true);
    expect(await open({ attemptId })).toEqual({ status: 409, body: { error: "already_paid", orderId: card.body.orderId } });
    expect(await create(checkout({ attemptId }))).toEqual({ status: 409, body: { error: "already_paid", orderId: card.body.orderId } });
    await query("UPDATE orders SET refund = 'refunded', refund_how = 'cancelled' WHERE id = $1", [card.body.orderId]);
    expect((await open({ attemptId })).status).toBe(200);
    expect((await create(checkout({ attemptId }))).status).toBe(200);
  });
});

describe("taking the money", () => {
  async function approved(over: Record<string, unknown> = {}) {
    const { body } = await open({ attemptId: newAttempt(), ...over });
    paypal.approve(body.paypalOrderId);
    return body as { paypalOrderId: string; orderId: string; amount: number };
  }

  it("marks the order paid and sends the documents once, however often it is asked", async () => {
    const { paypalOrderId, orderId } = await approved({ shipping: { method: "pickup", city: "Ashdod" } });
    const [one, two] = await Promise.all([capture(paypalOrderId), capture(paypalOrderId)]);
    for (const { status, body } of [one, two, await capture(paypalOrderId)]) {
      expect(status).toBe(200);
      expect(body).toMatchObject({ ok: true, orderId, pickupCityId: "Ashdod" });
    }
    paypal.readable = false; // a reload needs nothing from PayPal
    expect((await capture(paypalOrderId)).body).toMatchObject({ ok: true, invoice: "sent", email: "sent" });
    expect(paypal.invoice).toHaveLength(1);
    expect(paypal.invoice[0]).toMatchObject({ OrderDetails: { id: orderId, payment_method: "PayPal" } });
    expect(paypal.email).toHaveLength(2); // the buyer and the shop
    expect(await adminService.getOrder(orderId)).toMatchObject({
      status: "paid", paidWith: "paypal", transactionId: `CAPTURE${paypalOrderId}`, secondPayment: null,
    });
  });

  it("takes nothing before the approval, after a refusal, or for an unknown number", async () => {
    const { body } = await open({ attemptId: newAttempt() });
    expect(await capture(body.paypalOrderId)).toEqual({ status: 402, body: { ok: false, error: "not_completed" } });
    paypal.approve(body.paypalOrderId);
    paypal.mode = "INSTRUMENT_DECLINED";
    expect(await capture(body.paypalOrderId)).toEqual({ status: 402, body: { ok: false, error: "declined" } });
    paypal.mode = "COMPLETED";
    expect((await capture(body.paypalOrderId)).body.ok).toBe(true); // another card, same PayPal order

    const calls = paypal.captureCalls;
    for (const id of ["NOTOURS12345", "../../x", "", null, 5]) {
      expect((await capture(id)).body).toEqual({ ok: false, error: "not_completed" });
    }
    expect(paypal.captureCalls).toBe(calls);
  });

  it("finds out what happened when PayPal's answer is lost", async () => {
    const { paypalOrderId } = await approved();
    paypal.mode = "lost";
    expect((await capture(paypalOrderId)).body.ok).toBe(true);

    const other = await approved();
    paypal.mode = "silent";
    expect(await capture(other.paypalOrderId)).toEqual({ status: 502, body: { ok: false, error: "unknown" } });
    paypal.mode = "COMPLETED";
    paypal.readable = false;
    expect((await capture(other.paypalOrderId)).body).toEqual({ ok: false, error: "unknown" });
    paypal.readable = true;
    expect((await capture(other.paypalOrderId)).body.ok).toBe(true);
    expect(paypal.captureCalls).toBe(4);
    expect(paypal.invoice).toHaveLength(2);
  });

  it("does not open a second payment while the first one is held", async () => {
    const attemptId = newAttempt();
    const { paypalOrderId, orderId } = await approved({ attemptId });
    paypal.mode = "PENDING";
    expect((await capture(paypalOrderId)).body).toEqual({ ok: false, error: "unknown" });
    expect(paypal.invoice).toEqual([]);
    expect(await open({ attemptId })).toEqual({ status: 502, body: { error: "payment_unavailable" } });
    expect(paypal.orders.size).toBe(1);

    paypal.setCapture(paypalOrderId, { status: "COMPLETED" });
    expect((await notify("PAYMENT.CAPTURE.COMPLETED", paypalOrderId)).status).toBe(204);
    expect(paypal.invoice).toHaveLength(1);
    expect(await open({ attemptId })).toEqual({ status: 409, body: { error: "already_paid", orderId } });
  });

  it.each<[string, object]>([
    ["a smaller amount", { amount: { currency_code: "ILS", value: "1.00" } }],
    ["another currency", { amount: { currency_code: "USD", value: "625.00" } }],
  ])("does not accept %s", async (_name, over) => {
    const { paypalOrderId, orderId } = await approved();
    const { unit } = paypal.orders.get(paypalOrderId)!;
    const right = unit.amount.value;
    Object.assign(unit, over);
    if ("amount" in over && unit.amount.currency_code === "USD") unit.amount.value = right;
    expect((await capture(paypalOrderId)).body).toEqual({ ok: false, error: "unknown" });
    expect((await adminService.getOrder(orderId))!.status).toBe("created");
    expect(paypal.invoice).toEqual([]);
  });

  it("does not accept a payment made for another order", async () => {
    const { paypalOrderId } = await approved();
    paypal.orders.get(paypalOrderId)!.unit.custom_id = "SBOTHER";
    expect((await capture(paypalOrderId)).body).toEqual({ ok: false, error: "unknown" });
    expect(paypal.invoice).toEqual([]);
  });

  it("takes nothing for an order paid by card in the meantime", async () => {
    const attemptId = newAttempt();
    const card = await create(checkout({ attemptId }));
    const { paypalOrderId, orderId } = await approved({ attemptId });
    await confirm(redirectFor(card.body));
    expect(await capture(paypalOrderId)).toEqual({ status: 409, body: { ok: false, error: "already_paid", orderId } });
    expect(paypal.captureCalls).toBe(0);
  });
});

describe("an order paid twice", () => {
  async function paidByPayPal() {
    const attemptId = newAttempt();
    const card = await create(checkout({ attemptId }));
    const { body } = await open({ attemptId });
    paypal.approve(body.paypalOrderId);
    expect((await capture(body.paypalOrderId)).body.ok).toBe(true);
    return { card: card.body, orderId: body.orderId as string };
  }

  it("keeps a card payment that comes back after PayPal, and sends nothing again", async () => {
    const { card, orderId } = await paidByPayPal();
    for (let i = 0; i < 2; i++) expect((await confirm(redirectFor(card, { id: "405000001" }))).body.ok).toBe(true);
    expect(await adminService.getOrder(orderId)).toMatchObject({
      paidWith: "paypal", secondPayment: { with: "hyp", transactionId: "405000001", outcome: null },
    });
    expect(paypal.invoice).toHaveLength(1);
    expect((await adminService.listAudit(`order:${orderId}`)).map((l) => [l.field, l.newValue])).toEqual([["paidTwice", "hyp"]]);
    const { orders } = await adminService.listOrders({ needsAttention: true });
    expect(orders.map((o) => o.id)).toContain(orderId);
    expect(await adminService.refund(orderId, card.amount)).toEqual({ ok: false, error: "paid_twice" });
    // That card payment cannot pay another order.
    const next = await create(checkout({ attemptId: newAttempt() }));
    expect((await confirm(redirectFor(next.body, { id: "405000001" }))).body).toEqual({ ok: false, error: "payment_not_verified" });
  });

  it("keeps a card payment the owner records", async () => {
    const { orderId } = await paidByPayPal();
    expect(await adminService.recordPayment(orderId, { transactionId: "405000002", sendDocuments: true })).toEqual({
      ok: true, invoice: "sent", email: "sent", paidTwice: true,
    });
    expect((await adminService.getOrder(orderId))!.secondPayment).toEqual({ with: "hyp", transactionId: "405000002", outcome: null });
    expect(paypal.invoice).toHaveLength(1);
  });

  it("keeps a PayPal payment that lands after the card", async () => {
    const attemptId = newAttempt();
    const card = await create(checkout({ attemptId }));
    const { body } = await open({ attemptId });
    paypal.approve(body.paypalOrderId);
    paypal.mode = "PENDING";
    await capture(body.paypalOrderId);
    await confirm(redirectFor(card.body, { id: "405000003" }));
    paypal.setCapture(body.paypalOrderId, { status: "COMPLETED" });
    await notify("PAYMENT.CAPTURE.COMPLETED", body.paypalOrderId);
    expect(await adminService.getOrder(body.orderId)).toMatchObject({
      paidWith: "hyp", transactionId: "405000003",
      secondPayment: { with: "paypal", transactionId: `CAPTURE${body.paypalOrderId}`, outcome: null },
    });
    expect(paypal.invoice).toHaveLength(1);
  });

  const settle = async (orderId: string, body: unknown) =>
    answer(await settleRoute(adminPost(body), { params: Promise.resolve({ id: orderId }) }));
  const inAttention = async (id: string) =>
    (await adminService.listOrders({ needsAttention: true })).orders.some((order) => order.id === id);

  it("closes when the owner gave the card payment back, and PayPal can then be refunded", async () => {
    const { card, orderId } = await paidByPayPal();
    await confirm(redirectFor(card, { id: "405000011" }));
    const captureId = (await adminService.getOrder(orderId))!.transactionId!;
    for (const [body, status, error] of [
      [{ transactionId: "405000011" }, 400, "invalid_request"],
      [{ transactionId: "999", outcome: "given_back" }, 409, "unknown_transaction"],
      [{ transactionId: captureId, outcome: "wrong_number" }, 409, "payment_is_real"],
    ] as const) {
      expect(await settle(orderId, body)).toMatchObject({ status, body: { error } });
    }
    expect(await inAttention(orderId)).toBe(true);
    expect(await settle(orderId, { transactionId: "405000011", outcome: "given_back" })).toEqual({ status: 200, body: { ok: true } });
    expect(await settle(orderId, { transactionId: "405000011", outcome: "given_back" })).toMatchObject({ body: { error: "already_settled" } });
    expect(await inAttention(orderId)).toBe(false);
    expect(await adminService.getOrder(orderId)).toMatchObject({
      status: "paid", refund: "none", paidWith: "paypal", transactionId: captureId,
      secondPayment: { with: "hyp", transactionId: "405000011", outcome: "given_back" },
    });
    await confirm(redirectFor(card, { id: "405000011" })); // the buyer reloads the page
    expect(await inAttention(orderId)).toBe(false);
    expect(await adminService.refund(orderId, card.amount)).toMatchObject({ ok: true });
    expect(paypal.cancel).toEqual([]);
  });

  it("keeps the card payment when PayPal gave its own back, and refunds that one at Hyp", async () => {
    const { card, orderId } = await paidByPayPal();
    await confirm(redirectFor(card, { id: "405000012" }));
    const captureId = (await adminService.getOrder(orderId))!.transactionId!;
    const [kept] = [...paypal.orders.values()].flatMap((order) => order.captures);
    kept.status = "REFUNDED";
    expect((await notifyRefund(captureId)).status).toBe(204);
    expect(await adminService.getOrder(orderId)).toMatchObject({
      refund: "none", paidWith: "hyp", transactionId: "405000012",
      secondPayment: { with: "paypal", transactionId: captureId, outcome: "given_back" },
    });
    expect(await adminService.refund(orderId, card.amount)).toMatchObject({ ok: true, how: "cancelled" });
    expect(paypal.cancel).toEqual([expect.objectContaining({ TransId: "405000012" })]);
    expect(paypal.refundCalls).toBe(0);
  });

  it("closes a number typed by mistake, which may be the real one of another order", async () => {
    const { body: order } = await create(checkout({ attemptId: newAttempt() }));
    await adminService.recordPayment(order.orderId, { transactionId: "405000021", sendDocuments: false });
    await confirm(redirectFor(order, { id: "405000022" }));
    expect(await settle(order.orderId, { transactionId: "405000021", outcome: "wrong_number" })).toMatchObject({ status: 200 });
    expect(await adminService.getOrder(order.orderId)).toMatchObject({
      transactionId: "405000022", secondPayment: { transactionId: "405000021", outcome: "wrong_number" },
    });
    expect((await adminService.listAudit(`order:${order.orderId}`))[0]).toMatchObject({ field: "wrongNumber", newValue: "405000021" });
    // Nothing had been sent for the wrong number: the real payment gets its documents.
    expect(await adminService.getOrder(order.orderId)).toMatchObject({ invoice: "failed", email: "failed" });
    expect(await adminService.retry(order.orderId, { what: "invoice" })).toEqual({ ok: true, status: "sent" });

    const { body: other } = await create(checkout({ attemptId: newAttempt() }));
    expect((await confirm(redirectFor(other, { id: "405000021" }))).body.ok).toBe(true);
    expect(await settle(other.orderId, { transactionId: "405000021", outcome: "given_back" })).toMatchObject({ body: { error: "not_paid_twice" } });
    expect(await settle("SBNOPE", { transactionId: "1", outcome: "given_back" })).toMatchObject({ status: 404 });
  });
});

it("lets the owner type the right card number after a wrong one", async () => {
  const { body } = await open({ attemptId: newAttempt() });
  paypal.approve(body.paypalOrderId);
  await capture(body.paypalOrderId);
  const id = body.orderId;
  for (const transactionId of ["405000031", "405000032"]) {
    expect(await adminService.recordPayment(id, { transactionId, sendDocuments: false })).toMatchObject({ ok: true, paidTwice: true });
    expect(await adminService.getOrder(id)).toMatchObject({
      paidWith: "paypal", typedTransactionId: transactionId, invoice: "sent",
      secondPayment: { with: "hyp", transactionId, outcome: null },
    });
    expect(await adminService.settleSecondPayment(id, { transactionId, outcome: "wrong_number" })).toEqual({ ok: true });
    expect((await adminService.getOrder(id))!.invoice).toBe("sent");
  }
});

it("refuses a third payment typed by hand, and keeps the number of a real one", async () => {
  const card = await create(checkout({ attemptId: newAttempt() }));
  const id = card.body.orderId;
  await confirm(redirectFor(card.body, { id: "405000041" }));
  await confirm(redirectFor(card.body, { id: "405000042" }));
  for (let i = 0; i < 2; i++) expect((await confirm(redirectFor(card.body, { id: "405000043" }))).body.ok).toBe(true);
  const extra = (await adminService.listAudit(`order:${id}`)).filter((line) => line.field === "extraPayment");
  expect(extra.map((line) => line.newValue)).toEqual(["405000043"]);
  expect((await adminService.getOrder(id))!.secondPayment!.transactionId).toBe("405000042");

  const { body } = await open({ attemptId: newAttempt() });
  paypal.approve(body.paypalOrderId);
  await capture(body.paypalOrderId);
  await adminService.recordPayment(body.orderId, { transactionId: "405000044", sendDocuments: false });
  for (const settled of [false, true]) {
    if (settled) await adminService.settleSecondPayment(body.orderId, { transactionId: "405000044", outcome: "given_back" });
    expect(await adminService.recordPayment(body.orderId, { transactionId: "405000045", sendDocuments: false })).toEqual({
      ok: false, error: "already_paid",
    });
  }
});

describe("a PayPal refund", () => {
  async function paid() {
    const { body } = await open({ attemptId: newAttempt() });
    paypal.approve(body.paypalOrderId);
    await capture(body.paypalOrderId);
    const { orderId, amount } = body as { orderId: string; amount: number };
    return { orderId, amount, captureId: `CAPTURE${body.paypalOrderId}`, kept: paypal.orders.get(body.paypalOrderId)!.captures[0] };
  }
  const stateOf = async (id: string) => {
    const { refund, refundTransactionId } = (await adminService.getOrder(id))!;
    return [refund, refundTransactionId];
  };

  it("gives the money back once, in PayPal and never in Hyp", async () => {
    const { orderId, amount, captureId } = await paid();
    expect(await adminService.refund(orderId, 1)).toEqual({ ok: false, error: "amount_mismatch" });
    const [one, two] = await Promise.all([adminService.refund(orderId, amount), adminService.refund(orderId, amount)]);
    expect([one.ok, two.ok].sort()).toEqual([false, true]);
    expect(await stateOf(orderId)).toEqual(["refunded", "REFUND01"]);
    expect((await notifyRefund(captureId)).status).toBe(204);
    expect(paypal.refundCalls).toBe(1);
    expect([...paypal.cancel, ...paypal.refund]).toEqual([]);
    expect((await adminService.listAudit(`order:${orderId}`)).map((line) => line.field)).toEqual(["refunded"]);
  });

  it("can be tried again only when no money moved", async () => {
    const { orderId, amount } = await paid();
    paypal.refundMode = "TRANSACTION_DISPUTED";
    expect(await adminService.refund(orderId, amount)).toEqual({
      ok: false, error: "refused", reason: "other", code: "TRANSACTION_DISPUTED",
    });
    paypal.readable = false;
    expect(await adminService.refund(orderId, amount)).toMatchObject({ error: "refused", code: "PAYPAL_UNAVAILABLE" });
    expect(paypal.refundCalls).toBe(1);
    paypal.readable = true;
    paypal.refundMode = "lost";
    expect(await adminService.refund(orderId, amount)).toMatchObject({ ok: true });
    expect(await stateOf(orderId)).toEqual(["refunded", null]);
  });

  it.each(["silent", "PENDING"])("stays unknown when PayPal is %s, until the hourly check", async (mode) => {
    const { orderId, amount, kept } = await paid();
    paypal.refundMode = mode;
    expect(await adminService.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect(await adminService.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect(paypal.refundCalls).toBe(1);
    kept.status = "REFUNDED";
    await query("UPDATE orders SET refund_at = now() - interval '1 hour' WHERE id = $1", [orderId]);
    await runHourlyJobs();
    expect(await stateOf(orderId)).toEqual(["refunded", null]);
  });

  it("made in PayPal shows on the order; a partial one is left to the owner", async () => {
    const { orderId, amount, captureId, kept } = await paid();
    kept.status = "PARTIALLY_REFUNDED";
    await notifyRefund(captureId);
    expect(await stateOf(orderId)).toEqual(["none", null]);
    expect(logs.join()).toContain("partial");
    expect(await adminService.refund(orderId, amount)).toMatchObject({ error: "refused", code: "PARTIALLY_REFUNDED" });
    kept.status = "REFUNDED";
    await notifyRefund(captureId);
    expect(await stateOf(orderId)).toEqual(["refunded", null]);
    expect(paypal.refundCalls).toBe(0);
  });
});

describe("notifications", () => {
  it("believes only what PayPal signed, and passes the text on unchanged", async () => {
    const { body } = await open({ attemptId: newAttempt() });
    paypal.approve(body.paypalOrderId);
    paypal.mode = "PENDING";
    await capture(body.paypalOrderId);
    paypal.setCapture(body.paypalOrderId, { status: "COMPLETED" });
    paypal.authentic = false;
    expect((await notify("PAYMENT.CAPTURE.COMPLETED", body.paypalOrderId)).status).toBe(401);
    expect(paypal.invoice).toEqual([]);
    expect(paypal.webhookBody).toContain('"webhook_event":{"event_type":"PAYMENT.CAPTURE.COMPLETED",  "resource"');
    expect(JSON.parse(paypal.webhookBody).webhook_id).toBe("fake-webhook-id");
    expect((await webhookRoute(post({ event_type: "PAYMENT.CAPTURE.COMPLETED" }))).status).toBe(401);
    expect((await webhookRoute(post("not json"))).status).toBe(400);

    paypal.authentic = true;
    paypal.readable = false;
    expect((await notify("PAYMENT.CAPTURE.COMPLETED", body.paypalOrderId)).status).toBe(500); // sent again later
  });

  it("never takes money, and reports what it cannot place", async () => {
    const { body } = await open({ attemptId: newAttempt() });
    paypal.approve(body.paypalOrderId);
    for (const type of ["CHECKOUT.ORDER.APPROVED", "PAYMENT.CAPTURE.PENDING"]) {
      expect((await notify(type, body.paypalOrderId)).status).toBe(204);
    }
    expect(paypal.captureCalls).toBe(0);
    await notify("PAYMENT.CAPTURE.COMPLETED", "NOTOURS12345");
    await notify("PAYMENT.CAPTURE.REVERSED", body.paypalOrderId);
    expect(logs.join()).toMatch(/no order of ours.*money given back/);
  });
});

it("checks the other payments when PayPal cannot read one", async () => {
  await query("DELETE FROM orders");
  const held = [];
  for (let i = 0; i < 2; i++) {
    const { body } = await open({ attemptId: newAttempt() });
    paypal.approve(body.paypalOrderId);
    paypal.mode = "PENDING";
    await capture(body.paypalOrderId);
    paypal.setCapture(body.paypalOrderId, { status: "COMPLETED" });
    held.push(body);
  }
  await query("UPDATE orders SET created_at = created_at - interval '1 hour'");
  paypal.unreadableOrder = held[1].paypalOrderId; // the newest, so the first to be read
  await runHourlyJobs();
  expect((await adminService.getOrder(held[0].orderId))!.status).toBe("paid");
  expect((await adminService.getOrder(held[1].orderId))!.status).toBe("created");
  expect(logs.join()).toMatch(/not checked, next try in an hour.*"count":1/);
});

it("checks PayPal every hour, then says which unpaid orders have a paid twin", async () => {
  await query("DELETE FROM orders");
  await query("DELETE FROM unconfirmed_reports");
  const attemptId = newAttempt();
  const { body: held } = await open({ attemptId });
  paypal.approve(held.paypalOrderId);
  paypal.mode = "PENDING";
  await capture(held.paypalOrderId);
  paypal.setCapture(held.paypalOrderId, { status: "COMPLETED" });
  const twin = await create(checkout({ attemptId }));
  const alone = await create(checkout({ attemptId: newAttempt() }));
  const left = await open({ attemptId: newAttempt() });
  await query("UPDATE orders SET created_at = now() - interval '3 hours'");
  await runHourlyJobs();

  expect((await adminService.getOrder(held.orderId))!.status).toBe("paid");
  const list = paypal.email.find(({ subject }) => subject.includes("non confirmées"))!.html;
  const row = (id: string) => list.split("<tr>").find((line) => line.includes(`>${id}<`));
  expect(row(held.orderId)).toBeUndefined();
  expect(row(twin.body.orderId)).toContain(`Même tentative d’achat que ${held.orderId}, payée avec PayPal`);
  expect(row(left.body.orderId)).toContain("regardez aussi dans PayPal");
  expect(row(alone.body.orderId)).not.toMatch(/PayPal|tentative/);
});
