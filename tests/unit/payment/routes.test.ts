import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ORDER_TOKEN_TTL_MS } from "@/lib/payment/order-token";
import { products } from "@/lib/products";
import {
  FAKE, SHOP_EMAIL, captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "./helpers";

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

describe("verify: a paid order", () => {
  it("sends the invoice and both e-mails from the token, not from the request", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const evil = {
      items: [{ product: { id: "x", name: "EVIL", price: 1 }, quantity: 1 }],
      customer: { ...customer, email: "evil@example.test", firstName: "EVIL" },
      total: 1, orderId: "EVIL",
    };
    const res = await confirm(order.orderToken, redirectFor(order), evil);

    expect(res).toEqual({
      status: 200,
      body: { ok: true, orderId: order.orderId, pickupCity: null, invoice: "sent", email: "sent" },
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
    expect(JSON.stringify(calls)).not.toMatch(/evil/i);
    expect(logs).toEqual([]);
  });

  it("names the pickup city of a pickup order", async () => {
    stubProviders();
    const { body: order } = await create(checkout({ shipping: { method: "pickup", city: "Ashdod" } }));
    const res = await confirm(order.orderToken, redirectFor(order));
    expect(res.body).toMatchObject({ ok: true, pickupCity: "Ashdod" });
  });

  it("puts our VERIFY parameters first and keeps the redirect untouched", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const query = redirectFor(order, { amount: `${order.amount}.0` });
    const res = await confirm(order.orderToken, `What=SIGN&masof=other&${query}&KEY=mine&passp=mine`);
    expect(res.body.ok).toBe(true);
    expect(calls.verify).toEqual([
      `action=APISign&What=VERIFY&Masof=fake-masof&KEY=fake-hyp-key&PassP=fake-passp&${query}`,
    ]);
  });

  it("sends nothing on a second or concurrent verify", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const both = await Promise.all([1, 2].map(() => confirm(order.orderToken, redirectFor(order))));
    const again = await confirm(order.orderToken, redirectFor(order));
    expect(both.map((r) => r.body.invoice).sort()).toEqual(["already", "sent"]);
    expect(again.body).toEqual({ ok: true, orderId: order.orderId, pickupCity: null, invoice: "already", email: "already" });
    expect(calls.invoice).toHaveLength(1);
    expect(calls.email).toHaveLength(2);
  });

  it.each([
    ["refused", () => Response.json({ Success: false, ErrorMessage: customer.email })],
    ["not JSON", () => new Response("<html>")],
    ["down", () => { throw new Error(customer.email); }],
  ])("stays paid when the invoice is %s, and never retries it", async (_name, invoice) => {
    const calls = stubProviders({ invoice });
    const { body: order } = await create();
    const res = await confirm(order.orderToken, redirectFor(order));
    expect(res.body).toEqual({ ok: true, orderId: order.orderId, pickupCity: null, invoice: "failed", email: "sent" });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain(order.orderId);
    await confirm(order.orderToken, redirectFor(order));
    expect(calls.invoice).toHaveLength(1);
  });

  it("stays paid, with its invoice, when e-mails are refused", async () => {
    stubProviders({ email: () => Response.json({ name: "x", message: customer.email }, { status: 422 }) });
    const { body: order } = await create();
    const res = await confirm(order.orderToken, redirectFor(order));
    expect(res.body).toMatchObject({ ok: true, invoice: "sent", email: "failed" });
  });

  it("does not wait for ever for an e-mail", async () => {
    stubProviders({ email: () => new Promise<Response>(() => {}) });
    const { body: order } = await create();
    vi.useFakeTimers();
    const pending = confirm(order.orderToken, redirectFor(order));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await pending).body).toMatchObject({ ok: true, invoice: "sent", email: "failed" });
  });

  it("skips the shop copy, with one log line, when its address is not set", async () => {
    vi.stubEnv("ORDER_COPY_EMAIL", "");
    const calls = stubProviders();
    const { body: order } = await create();
    const res = await confirm(order.orderToken, redirectFor(order));
    expect(res.body).toMatchObject({ invoice: "sent", email: "sent" });
    expect(calls.email.map((e) => e.to)).toEqual([customer.email]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain("ORDER_COPY_EMAIL");
  });
});

describe("verify: not paid means nothing is sent", () => {
  it.each(["700", "800", "00", "0.0", "", "6"])("redirect CCode %j, although VERIFY would say 0", async (ccode) => {
    const calls = stubProviders();
    const { body: order } = await create();
    const res = await confirm(order.orderToken, redirectFor(order, { ccode }));
    expect(res.body).toEqual({ ok: false, error: ccode ? "payment_not_completed" : "invalid_request" });
    expect(calls.verify).toEqual([]);
    expectNothingSent(calls);
    // Control: the same order is accepted with the real code.
    expect((await confirm(order.orderToken, redirectFor(order))).body.ok).toBe(true);
  });

  it("a wrong amount or another order's id", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const { body: other } = await create();
    for (const query of [
      redirectFor(order, { amount: "1" }),
      redirectFor(order, { amount: `${order.amount}.01` }),
      redirectFor(order, { order: other.orderId }),
    ]) {
      expect(await confirm(order.orderToken, query)).toEqual({ status: 400, body: { ok: false, error: "invalid_order" } });
    }
    expect(calls.verify).toEqual([]);
    expectNothingSent(calls);
    expect((await confirm(order.orderToken, redirectFor(order))).body.ok).toBe(true);
  });

  it("a tampered, missing or expired token", async () => {
    const calls = stubProviders();
    const { body: order } = await create();
    const [payload, signature] = order.orderToken.split(".");
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    data.customer.email = "evil@example.test";
    const forged = `${Buffer.from(JSON.stringify(data)).toString("base64url")}.${signature}`;
    for (const token of [forged, undefined, 7]) {
      expect((await confirm(token, redirectFor(order))).body).toEqual({ ok: false, error: "invalid_order" });
    }
    vi.useFakeTimers({ now: Date.now() + ORDER_TOKEN_TTL_MS, toFake: ["Date"] });
    expect((await confirm(order.orderToken, redirectFor(order))).body.error).toBe("invalid_order");
    vi.useRealTimers();
    expect(calls.verify).toEqual([]);
    expectNothingSent(calls);
    expect((await confirm(order.orderToken, redirectFor(order))).body.ok).toBe(true);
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
    expect((await confirm(order.orderToken, redirectFor(order))).body).toEqual({ ok: false, error });
    expect(calls.verify).toHaveLength(1);
    expectNothingSent(calls);
  });

  it("can still be confirmed after Hyp was briefly unreachable", async () => {
    let down = true;
    const calls = stubProviders({ verify: () => (down ? new Response("", { status: 503 }) : new Response("CCode=0")) });
    const { body: order } = await create();
    expect((await confirm(order.orderToken, redirectFor(order))).body.ok).toBe(false);
    down = false;
    expect((await confirm(order.orderToken, redirectFor(order))).body).toMatchObject({ ok: true, invoice: "sent" });
    expect(calls.invoice).toHaveLength(1);
  });
});
