import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as captureRoute } from "@/app/api/paypal/capture/route";
import { POST as createRoute } from "@/app/api/paypal/create-order/route";
import { POST as webhookRoute } from "@/app/api/paypal/webhook/route";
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
type Kept = { status: string; unit: Unit; captures: object[]; sent: unknown };

/** PayPal, reduced to what the documentation says of each call. */
function stubPayPal() {
  const providers = stubProviders();
  const others = globalThis.fetch;
  const orders = new Map<string, Kept>();
  const paypal = {
    ...providers,
    orders,
    captureCalls: 0,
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
      if (!paypal.readable) return new Response("", { status: 503 });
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
      paidWith: "paypal", secondPayment: { with: "hyp", transactionId: "405000001" },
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

  it("keeps a card payment the owner records, and never refunds PayPal at Hyp", async () => {
    const { card, orderId } = await paidByPayPal();
    expect(await adminService.refund(orderId, card.amount)).toEqual({ ok: false, error: "refund_in_paypal" });
    expect(await adminService.recordPayment(orderId, { transactionId: "405000002", sendDocuments: true })).toEqual({
      ok: true, invoice: "sent", email: "sent", paidTwice: true,
    });
    expect((await adminService.getOrder(orderId))!.secondPayment).toEqual({ with: "hyp", transactionId: "405000002" });
    expect(paypal.invoice).toHaveLength(1);
    expect(paypal.cancel).toEqual([]);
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
      secondPayment: { with: "paypal", transactionId: `CAPTURE${body.paypalOrderId}` },
    });
    expect(paypal.invoice).toHaveLength(1);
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
