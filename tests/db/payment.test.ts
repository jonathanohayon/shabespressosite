import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_VERSION } from "@/config/marketing-consent";
import { query } from "@/lib/db";
import { forgetUnpaidCustomers, listOrders } from "@/lib/orders/store";
import { accessories, machines, products } from "@/lib/products";
import {
  FAKE, SHOP_EMAIL, captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

let logs: string[];
beforeEach(() => {
  useFakeEnv();
  logs = captureLogs();
});
afterEach(() => {
  // Holds for every scenario in this file, successes and failures alike.
  const written = logs.join("\n");
  for (const secret of [...Object.values(FAKE), ...Object.values(customer), "signature=", "http"]) {
    expect(written).not.toContain(secret);
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const statusOf = async (id: string) =>
  (await query<{ status: string }>("SELECT status FROM orders WHERE id = $1", [id]))[0].status;

const expectNothingSent = (calls: ReturnType<typeof stubProviders>) => {
  expect(calls.invoice).toEqual([]);
  expect(calls.email).toEqual([]);
};

describe("create-payment", () => {
  it("signs the server's amount, whatever the browser claims", async () => {
    const calls = stubProviders();
    const { status, body } = await create({ ...checkout(), total: 1, subtotal: 1, shippingCost: 0 });
    const subtotal = products[0].price * 2;
    expect(status).toBe(200);
    expect(body).toMatchObject({
      subtotal, amount: subtotal + body.shippingCost, currency: "ILS",
      url: expect.stringContaining("signature=fake"),
    });
    const sent = calls.sign[0].searchParams;
    expect(sent.get("Amount")).toBe((subtotal + body.shippingCost).toFixed(2));
    expect(sent.get("Order")).toBe(body.orderId);
    expect(sent.get("successUrl")).toMatch(/\/fr\/success$/);
    expect(sent.get("cancelUrl")).toMatch(/\/fr\/cart$/);
    expect(JSON.stringify(body)).not.toMatch(/fake-(hyp|passp|masof)/);
  });

  it("offers 1 to 3 payments without interest on every order", async () => {
    const calls = stubProviders();
    for (const { id, accessory } of products) {
      for (const locale of ["fr", "en", "he"]) {
        // An accessory alone cannot be picked up.
        const pickup = accessory ? [] : [{ method: "pickup", city: "Ashdod" }];
        for (const shipping of [{ method: "home", country: "FR" }, ...pickup]) {
          const order = checkout({
            locale, shipping, items: [{ id, quantity: 1 }], customer: { ...customer, zip: "75001" },
          });
          expect((await create(order)).status).toBe(200);
        }
      }
    }
    expect(calls.sign).toHaveLength(machines.length * 6 + accessories.length * 3);
    for (const { searchParams } of calls.sign) {
      expect(searchParams.getAll("Tash")).toEqual(["3"]);
      expect(searchParams.getAll("tashType")).toEqual(["1"]);
      expect(searchParams.has("FixTash")).toBe(false); // the buyer chooses
    }
  });

  it("refuses bad input before calling Hyp", async () => {
    const calls = stubProviders();
    expect(await create(checkout({ items: [] }))).toEqual({ status: 400, body: { error: "invalid_items" } });
    expect(await create("not json")).toEqual({ status: 400, body: { error: "invalid_request" } });
    expect(await create(checkout({ pad: "x".repeat(40_000) }))).toEqual({ status: 400, body: { error: "invalid_request" } });
    expect(calls.sign).toEqual([]);
  });

  it.each([
    ["refuses", () => new Response("CCode=901&KEY=fake-hyp-key")],
    ["is down", () => { throw new Error("connect https://x/?KEY=fake-hyp-key"); }],
  ])("answers a generic error when Hyp %s", async (_name, sign) => {
    stubProviders({ sign });
    expect(await create()).toEqual({ status: 502, body: { error: "payment_unavailable" } });
    expect(logs).toHaveLength(1);
  });
});

describe("the order is recorded before the link is given", () => {
  it("with what the server priced", async () => {
    stubProviders();
    const { body: order } = await create({ ...checkout(), attemptId: "attempt-1234" });
    const [row] = await query("SELECT * FROM orders WHERE id = $1", [order.orderId]);
    expect(order.orderId).toMatch(/^SB\d{4,}$/);
    expect(row).toMatchObject({
      attempt_id: "attempt-1234", status: "created", locale: "fr", method: "home", country: "IL",
      total_agorot: order.amount * 100, shipping_agorot: order.shippingCost * 100,
      customer: { ...customer, country: "IL" }, invoice: "not_due", email: "not_due",
    });
  });

  it.each([undefined, 7, "short", "x".repeat(65), "<script>alert(1)</script>"])(
    "counts a link alone when its attempt id is %j",
    async (attemptId) => {
      stubProviders();
      const { body: order } = await create({ ...checkout(), attemptId });
      const [row] = await query("SELECT attempt_id FROM orders WHERE id = $1", [order.orderId]);
      expect(row.attempt_id).toBe(order.orderId);
    },
  );

  it.each<[string, unknown, boolean, string | null]>([
    ["a tick", { accepted: true, version: CONSENT_VERSION }, true, CONSENT_VERSION],
    ["no tick", { accepted: false, version: CONSENT_VERSION }, false, CONSENT_VERSION],
    ["no box", undefined, false, null],
    ["a tick for an unknown wording", { accepted: true, version: "2020-01-01" }, false, null],
    ["a tick for an inherited name", { accepted: true, version: "toString" }, false, null],
    ["a tick that is not a yes", { accepted: "true", version: CONSENT_VERSION }, false, CONSENT_VERSION],
    ["a bare yes", true, false, null],
  ])("stores the marketing answer: %s", async (_name, marketingConsent, accepted, version) => {
    stubProviders();
    const { status, body: order } = await create({ ...checkout(), marketingConsent });
    expect(status).toBe(200);
    const [row] = await query("SELECT * FROM orders WHERE id = $1", [order.orderId]);
    expect(row).toMatchObject({ marketing_accepted: accepted, marketing_version: version, locale: "fr" });
  });

  it("and no link is given when the database is down", async () => {
    stubProviders();
    const { body: order } = await create();
    const good = process.env.DATABASE_URL;
    vi.stubEnv("DATABASE_URL", "postgresql://test@/nope?host=/tmp/no-such-dir");
    expect(await create()).toEqual({ status: 502, body: { error: "payment_unavailable" } });
    expect(await confirm(redirectFor(order))).toEqual({
      status: 502, body: { ok: false, error: "verification_unavailable" },
    });
    vi.stubEnv("DATABASE_URL", good);
    expect((await confirm(redirectFor(order))).body).toMatchObject({ ok: true, invoice: "sent" });
  });
});

describe("verify: a paid order", () => {
  it("sends the invoice and both e-mails from our record, not from the request", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const evil = {
      items: [{ product: { id: "x", name: "EVIL", price: 1 }, quantity: 1 }],
      customer: { ...customer, email: "evil@example.test", firstName: "EVIL" },
      total: 1, orderId: "EVIL",
    };
    const res = await confirm(redirectFor(order), evil);

    expect(res).toEqual({
      status: 200,
      body: { ok: true, orderId: order.orderId, pickupCity: null, pickupCityId: null, invoice: "sent", email: "sent" },
    });
    expect(calls.invoice).toHaveLength(1);
    expect(calls.invoice[0]).toMatchObject({
      OrderDetails: { id: order.orderId, billing_email: customer.email, total: order.amount.toFixed(2) },
    });
    const products_ = calls.invoice[0].Products as { price: number; quantity: number }[];
    expect(products_.reduce((s, p) => s + p.price * p.quantity, 0)).toBe(order.amount);
    expect(calls.email.map((e) => e.to).sort()).toEqual([customer.email, SHOP_EMAIL].sort());
    expect(new Set(calls.email.map((e) => e.key)).size).toBe(2);
    for (const { html } of calls.email) expect(html).toContain(order.orderId);
    // Each side replies to the other.
    expect(Object.fromEntries(calls.email.map((e) => [e.to, e.replyTo]))).toEqual({
      [customer.email]: SHOP_EMAIL,
      [SHOP_EMAIL]: customer.email,
    });
    expect(JSON.stringify(calls)).not.toMatch(/evil/i);
    expect(logs).toEqual([]);
  });

  it("names the pickup city of a pickup order", async () => {
    stubProviders();
    const { body: order } = await create(checkout({ shipping: { method: "pickup", city: "Ashdod" } }));
    const res = await confirm(redirectFor(order));
    expect(res.body).toMatchObject({ ok: true, pickupCity: "Ashdod", pickupCityId: "Ashdod" });
  });

  it("puts our VERIFY parameters first and keeps the redirect untouched", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const query = redirectFor(order, { amount: `${order.amount}.0` });
    const res = await confirm(`What=SIGN&masof=other&${query}&KEY=mine&passp=mine`);
    expect(res.body.ok).toBe(true);
    expect(calls.verify).toEqual([
      `action=APISign&What=VERIFY&Masof=fake-masof&KEY=fake-hyp-key&PassP=fake-passp&${query}`,
    ]);
  });

  it("sends everything once, however many confirmations arrive", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const all = await Promise.all(Array.from({ length: 8 }, () => confirm(redirectFor(order))));
    for (const res of all) expect(res.body.ok).toBe(true);
    // A new process has nothing in memory: only the table can remember.
    vi.resetModules();
    const { POST } = await import("@/app/api/hyp/verify/route");
    const again = await POST(new Request("http://shop.test", {
      method: "POST", body: JSON.stringify({ query: redirectFor(order) }),
    }));
    expect(await again.json()).toEqual({
      ok: true, orderId: order.orderId, pickupCity: null, pickupCityId: null, invoice: "sent", email: "sent",
    });
    expect(calls.invoice).toHaveLength(1);
    expect(calls.email).toHaveLength(2);
  });

  it.each([
    ["refused", "failed", () => Response.json({ Success: false, ErrorMessage: customer.email })],
    ["not JSON", "unknown", () => new Response("<html>")],
    ["down", "unknown", () => { throw new Error(customer.email); }],
  ])("stays paid when the invoice is %s: %s, and never retries alone", async (_name, outcome, invoice) => {
    const calls = stubProviders({ invoice });
    const { body: order } = await create();
    const expected = { ok: true, orderId: order.orderId, pickupCity: null, pickupCityId: null, invoice: outcome, email: "sent" };
    expect((await confirm(redirectFor(order))).body).toEqual(expected);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain(order.orderId);
    expect((await confirm(redirectFor(order))).body).toEqual(expected);
    expect(calls.invoice).toHaveLength(1);
  });

  it("is confirmed days later, or after a refused try", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    await query("UPDATE orders SET created_at = now() - interval '6 days' WHERE id = $1", [order.orderId]);
    expect((await confirm(redirectFor(order, { ccode: "6" }))).body.ok).toBe(false);
    expect((await confirm(redirectFor(order))).body).toMatchObject({ ok: true, invoice: "sent" });
    expect(calls.invoice).toHaveLength(1);
    // A late refusal cannot undo a payment.
    await confirm(redirectFor(order, { ccode: "6" }));
    expect(await statusOf(order.orderId)).toBe("paid");
  });

  it("is still recorded when its customer was already deleted", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    await query("UPDATE orders SET created_at = now() - interval '61 days' WHERE id = $1", [order.orderId]);
    await forgetUnpaidCustomers();
    expect((await confirm(redirectFor(order))).body).toMatchObject({ ok: true, invoice: "failed", email: "failed" });
    expect(await statusOf(order.orderId)).toBe("paid");
    expectNothingSent(calls);
    expect((await listOrders({ needsAttention: true, limit: 100 })).map((o) => o.id)).toContain(order.orderId);
  });

  it("stays paid, with its invoice, when e-mails are refused", async () => {
    stubProviders({ email: () => Response.json({ statusCode: 422, name: "x", message: customer.email }, { status: 422 }) });
    const { body: order } = await create();
    const res = await confirm(redirectFor(order));
    expect(res.body).toMatchObject({ ok: true, invoice: "sent", email: "failed" });
  });

  it("does not wait for ever for an e-mail", async () => {
    const calls = stubProviders({ email: () => new Promise<Response>(() => {}) });
    const { body: order } = await create();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pending = confirm(redirectFor(order));
    while (calls.email.length < 2) await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await pending).body).toMatchObject({ ok: true, invoice: "sent", email: "unknown" });
  });

  it("skips the shop copy, with one log line, when its address is not set", async () => {
    vi.stubEnv("ORDER_COPY_EMAIL", "");
    const calls = stubProviders();
    const { body: order } = await create();
    const res = await confirm(redirectFor(order));
    expect(res.body).toMatchObject({ invoice: "sent", email: "sent" });
    expect(calls.email.map((e) => e.to)).toEqual([customer.email]);
    expect(calls.email[0].replyTo).toBeUndefined();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain("no address for the shop copy");
  });
});

describe("verify: not paid means nothing is sent", () => {
  it.each(["700", "800", "00", "0.0", ""])("redirect CCode %j, although VERIFY would say 0", async (ccode) => {
    const calls = stubProviders();
    const { body: order } = await create();
    const res = await confirm(redirectFor(order, { ccode }));
    expect(res.body).toEqual({ ok: false, error: ccode ? "payment_not_completed" : "invalid_request" });
    expect(calls.verify).toEqual([]);
    expectNothingSent(calls);
    expect(await statusOf(order.orderId)).toBe("created");
    // Control: the same order is accepted with the real code.
    expect((await confirm(redirectFor(order))).body.ok).toBe(true);
  });

  it("a wrong amount", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    for (const query of [
      redirectFor(order, { amount: "1" }),
      redirectFor(order, { amount: `${order.amount}.01` }),
    ]) {
      expect(await confirm(query)).toEqual({ status: 400, body: { ok: false, error: "invalid_order" } });
    }
    expect(calls.verify).toEqual([]);
    expectNothingSent(calls);
    expect((await confirm(redirectFor(order))).body.ok).toBe(true);
  });

  it("a second order, with a transaction that already paid one", async () => {
    const calls = stubProviders();
    const { body: first } = await create();
    const { body: second } = await create();
    await confirm(redirectFor(first, { id: "42" }));
    expect((await confirm(redirectFor(second, { id: "42" }))).body).toEqual({ ok: false, error: "payment_not_verified" });
    expect(await statusOf(second.orderId)).toBe("created");
    expect(calls.invoice).toHaveLength(1);
  });

  it("an order we never recorded", async () => {
    const calls = stubProviders();
    const unknown = { orderId: "SB00000000000000", amount: 330 };
    expect((await confirm(redirectFor(unknown))).body).toEqual({ ok: false, error: "invalid_order" });
    expect(calls.verify).toEqual([]);
  });

  it("a refusal, recorded as failed only when it really comes from Hyp", async () => {
    let authentic = false;
    const calls = stubProviders({ verify: () => new Response(authentic ? "CCode=0" : "CCode=902") });
    const { body: order } = await create();
    const refusal = redirectFor(order, { ccode: "33" });
    const expected = { status: 402, body: { ok: false, error: "payment_not_completed" } };
    expect(await confirm(refusal)).toEqual(expected);
    expect(await statusOf(order.orderId)).toBe("created");
    authentic = true;
    expect(await confirm(refusal)).toEqual(expected);
    expect(await statusOf(order.orderId)).toBe("failed");
    expectNothingSent(calls);
  });

  it.each([
    ["a non-zero code", () => new Response("CCode=902"), "payment_not_verified"],
    ["an ambiguous reply", () => new Response("CCode=0&CCode=902"), "payment_not_verified"],
    ["an empty reply", () => new Response(""), "payment_not_verified"],
    ["an HTTP error", () => new Response("CCode=0", { status: 500 }), "verification_unavailable"],
    ["a network failure", () => { throw new Error("https://x/?KEY=fake-hyp-key"); }, "verification_unavailable"],
  ])("Hyp VERIFY gives %s", async (_name, verify, error) => {
    const calls = stubProviders({ verify });
    const { body: order } = await create();
    expect((await confirm(redirectFor(order))).body).toEqual({ ok: false, error });
    expect(calls.verify).toHaveLength(1);
    expectNothingSent(calls);
  });

  it("can still be confirmed after Hyp was briefly unreachable", async () => {
    let down = true;
    const calls = stubProviders({ verify: () => (down ? new Response("", { status: 503 }) : new Response("CCode=0")) });
    const { body: order } = await create();
    expect((await confirm(redirectFor(order))).body.ok).toBe(false);
    down = false;
    expect((await confirm(redirectFor(order))).body).toMatchObject({ ok: true, invoice: "sent" });
    expect(calls.invoice).toHaveLength(1);
  });
});
