import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  ONLINE_PAYMENT_OPEN: true,
  FOREIGN_OPEN: { USD: true, EUR: true },
}));

import { POST as confirmationRoute } from "@/app/api/checkout/free/confirmation/route";
import { POST as freeRoute } from "@/app/api/checkout/free/route";
import { POST as checkRoute } from "@/app/api/coupons/check/route";
import { POST as cardRoute } from "@/app/api/hyp/create-payment/route";
import { POST as captureRoute } from "@/app/api/paypal/capture/route";
import { POST as paypalRoute } from "@/app/api/paypal/create-order/route";
import { adminService as admin } from "@/lib/admin/service";
import { addDays, shopDate } from "@/lib/catalog/dates";
import type { CouponInput } from "@/lib/coupons/types";
import { query } from "@/lib/db";
import { products } from "@/lib/products";
import { captureLogs, checkout, confirm, customer, redirectFor, useFakeEnv } from "../unit/payment/helpers";
import { KEYS, stubPayPal } from "./paypal-stub";

type Body = Record<string, unknown>;
const call = async (route: (req: Request) => Promise<Response>, body: unknown, ip = "1.1.1.1") => {
  const res = await route(new Request("http://shop.test/api", { method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json(), headers: res.headers };
};
const pickup = { method: "pickup", city: "Jerusalem" };
const card = (over: Body = {}) => call(cardRoute, checkout(over));
const paypalOrder = (over: Body = {}) => call(paypalRoute, checkout(over));
const free = (over: Body = {}) => call(freeRoute, checkout({ shipping: pickup, expectedTotal: 0, ...over }));
const check = (code: unknown, ip?: string) => call(checkRoute, { code }, ip);
const today = shopDate(new Date());
const input = (over: Partial<CouponInput> = {}): CouponInput => ({
  code: "SAMPLE10", name: "Internal name", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false,
  startsOn: today, endsOn: null, maxUses: null, oncePerCustomer: false, ...over,
});
async function coupon(over: Partial<CouponInput> = {}) {
  const saved = await admin.saveCoupon(null, input(over));
  if (!saved.ok) throw new Error(saved.errors.join());
  return saved.value;
}
const refused = (reason: string, extra: object = {}) => ({ status: 409, body: { error: "coupon_refused", reason, ...extra } });
const payCard = async (over: Body) => {
  const { status, body } = await card(over);
  expect(status).toBe(200);
  expect((await confirm(redirectFor(body))).body.ok).toBe(true);
  return body as { orderId: string; amount: number };
};
const uses = async () => (await admin.listCoupons())[0].uses;
const price = products[0].price;
let attempts = 0;
const attemptId = () => `attempt-coupon-${++attempts}`;
let paypal: ReturnType<typeof stubPayPal>;
let logs: string[];

beforeEach(async () => {
  useFakeEnv();
  for (const [name, value] of Object.entries(KEYS)) vi.stubEnv(name, value);
  logs = captureLogs();
  paypal = stubPayPal();
  for (const table of ["paypal_captures", "orders", "coupons", "coupon_tries"]) await query(`DELETE FROM ${table}`);
});
afterEach(() => {
  expect(logs.join()).not.toMatch(/Dana|Testfield/);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("checking a code", () => {
  it("gives the rule, without the shop's own words", async () => {
    await coupon({ maxUses: 5 });
    expect(await check("  sample10 ")).toMatchObject({ status: 200 });
    expect((await check("sample10")).body).toEqual({
      ok: true, coupon: { code: "SAMPLE10", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false },
    });
  });

  it("says why not, the same at the check and on each way to pay", async () => {
    const saved = await coupon({ code: "OFF" });
    await admin.setCouponActive(saved.id, false);
    await coupon({ code: "LATER", startsOn: addDays(today, 1) });
    await coupon({ code: "ENDED", startsOn: addDays(today, -5), endsOn: addDays(today, -1) });
    await coupon({ code: "OTHER", productId: products[1].id });
    await coupon({ code: "BIG", minimumSubtotal: 2 * price + 1 });
    await coupon({ code: "GIFT", type: "buy_get", value: 2, freeQuantity: 1 });
    await coupon({ code: "LASTDAY", startsOn: addDays(today, -5), endsOn: today });
    expect((await check("LASTDAY")).status).toBe(200);
    for (const [code, answer] of [
      ["NOPE", refused("not_valid")], ["OFF", refused("not_valid")], ["LATER", refused("not_valid")], ["ENDED", refused("expired")],
      // The cart works these out by itself: the check gives their rule.
      ["OTHER", refused("not_applicable")], ["GIFT", refused("quantity_not_reached", { quantity: 3, free: 1 })], ["BIG", refused("minimum_not_reached", { minimum: 2 * price + 1 })],
    ] as const) {
      await query("DELETE FROM coupon_tries");
      const checked = await check(code);
      if (["OTHER", "BIG", "GIFT"].includes(code)) expect(checked).toMatchObject({ status: 200, body: { ok: true, coupon: { code } } });
      else expect({ status: checked.status, body: checked.body }).toEqual(answer);
      for (const reply of [await card({ coupon: code }), await paypalOrder({ coupon: code }), await free({ coupon: code })]) {
        expect({ status: reply.status, body: reply.body }).toEqual(answer);
      }
    }
    expect(await query("SELECT 1 FROM orders")).toEqual([]);
    expect((await check(5)).status).toBe(400);
    expect((await card({ coupon: 5 })).status).toBe(400);
  });

  it("stops guesses from one address on every route, and never an order without a coupon", async () => {
    await coupon();
    const guesses = await Promise.all(Array.from({ length: 12 }, (_, i) => check(`GUESS${i}`)));
    expect(guesses.map(({ status }) => status).sort()).toEqual([...Array(10).fill(409), 429, 429]);
    for (const reply of [await check("SAMPLE10"), await card({ coupon: "SAMPLE10" }), await free({ coupon: "SAMPLE10" })]) {
      expect(reply).toMatchObject({ status: 429, body: { error: "too_many_tries", retryAfterSeconds: expect.any(Number) } });
      expect(Number(reply.headers.get("Retry-After"))).toBeGreaterThan(0);
    }
    expect((await card()).status).toBe(200);
    expect((await check("SAMPLE10", "2.2.2.2")).status).toBe(200);
    await query("INSERT INTO coupon_tries (ip) SELECT 'x' FROM generate_series(1, 500)");
    expect((await check("SAMPLE10", "2.2.2.2")).status).toBe(429);
    await query("UPDATE coupon_tries SET at = now() - interval '16 minutes'");
    expect((await check("SAMPLE10")).status).toBe(200);
  });
});

describe("a discounted order", () => {
  it("by card: Hyp, the invoice, the e-mails, the admin and the statistics agree", async () => {
    await coupon({ code: "ONCE50", value: 50, oncePerOrder: true });
    const discount = Math.ceil(price / 2);
    const total = 2 * price - discount + 35;
    const { status, body } = await card({ coupon: "once50", expectedTotal: total });
    expect({ status, body }).toMatchObject({ status: 200, body: { amount: total, subtotal: 2 * price, discount, shippingCost: 35 } });
    expect(paypal.sign[0].searchParams.get("Amount")).toBe(total.toFixed(2));
    expect((await confirm(redirectFor({ ...body, amount: 2 * price + 35 }))).body.ok).toBe(false);
    expect((await confirm(redirectFor(body))).body.ok).toBe(true);

    const [invoice] = paypal.invoice as { OrderDetails: { total: string }; Products: { quantity: number; price: number }[] }[];
    expect(invoice.OrderDetails.total).toBe(total.toFixed(2));
    expect(invoice.Products.reduce((sum, line) => sum + Math.round(line.price * 100) * line.quantity, 0)).toBe(total * 100);
    for (const { html } of paypal.email) expect(html).toContain(`−₪${discount}`);
    expect(await admin.getOrder(body.orderId)).toMatchObject({
      total, subtotal: 2 * price, shippingCost: 35, paidWith: "hyp",
      coupon: { code: "ONCE50", type: "percent", value: 50, discount, shippingWaived: 0 },
    });
    const { current } = (await admin.getStats({ preset: "today" }))!;
    expect(current).toMatchObject({ revenue: total, deliveryRevenue: 35, byProduct: [{ revenue: 2 * price - discount }] });
    expect(await uses()).toBe(1);
  });

  it("a sale price and a free machine: charged, kept with the order and shown in the admin", async () => {
    const { id } = products[0];
    await coupon({ code: "SALE", type: "fixed_price", value: price - 50, productId: id });
    await coupon({ code: "GIFT", type: "buy_get", value: 1, freeQuantity: 1 });
    const sale = await payCard({ coupon: "SALE" });
    expect(sale.amount).toBe(2 * (price - 50) + 35);
    expect((await admin.getOrder(sale.orderId))!.coupon).toMatchObject({ type: "fixed_price", value: price - 50, freeQuantity: null, discount: 100 });
    const gift = await payCard({ coupon: "GIFT" });
    expect(gift.amount).toBe(price + 35);
    expect((await admin.getOrder(gift.orderId))!.coupon).toMatchObject({ type: "buy_get", value: 1, freeQuantity: 1, discount: price });
  });

  it("by PayPal, in shekels and in dollars: the parts add up to the amount charged", async () => {
    await query("INSERT INTO exchange_rates (currency, rate, published_at) VALUES ('USD', 33330, now()) ON CONFLICT (currency) DO UPDATE SET rate = 33330, published_at = now()");
    await coupon();
    await coupon({ code: "SHIP", type: "free_shipping", value: 0 });
    const abroad = { currency: "USD", shipping: { method: "home", country: "US" }, customer: { ...customer, zip: "10001" } };
    for (const over of [{ coupon: "SAMPLE10" }, { coupon: "SAMPLE10", ...abroad }, { coupon: "SHIP" }, { coupon: "SHIP", ...abroad }]) {
      const { body } = await paypalOrder(over);
      const { purchase_units: [{ amount, items }] } = paypal.orders.get(body.paypalOrderId)!.sent as {
        purchase_units: { amount: { value: string; breakdown: Record<string, { value: string; currency_code: string }> }; items: { quantity: string; unit_amount: { value: string } }[] }[];
      };
      const { item_total, shipping, discount } = amount.breakdown;
      const off = Number(discount?.value ?? 0);
      expect(off > 0).toBe(over.coupon === "SAMPLE10");
      expect(Number(shipping.value) > 0).toBe(over.coupon === "SAMPLE10");
      expect(Number(amount.value)).toBe(Number(item_total.value) - off + Number(shipping.value));
      expect(Number(item_total.value)).toBe(items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_amount.value), 0));
      expect(body).toMatchObject({ amount: Number(amount.value), discount: off });
      paypal.approve(body.paypalOrderId);
      expect((await call(captureRoute, { paypalOrderId: body.paypalOrderId })).body.ok).toBe(true);
      const kept = (await admin.getOrder(body.orderId))!;
      expect((kept.foreign ?? kept).total).toBe(body.amount);
      if (over.coupon === "SHIP") expect(kept.coupon!.shippingWaived).toBeGreaterThan(0);
    }
  });

  it("asks again when the coupon has changed, and opens another payment", async () => {
    const saved = await coupon();
    const attempt = attemptId();
    const before = (await paypalOrder({ coupon: "SAMPLE10", attemptId: attempt })).body;
    expect((await paypalOrder({ coupon: "SAMPLE10", attemptId: attempt })).body).toEqual(before);
    await admin.saveCoupon(saved.id, input({ value: 20 }));
    const changed = { coupon: "SAMPLE10", attemptId: attempt, expectedTotal: before.amount };
    const now = 2 * price - Math.ceil((2 * price * 20) / 100) + 35;
    for (const reply of [await card(changed), await paypalOrder(changed)]) {
      expect({ status: reply.status, body: reply.body }).toEqual({ status: 409, body: { error: "price_changed", amount: now } });
    }
    const after = (await paypalOrder({ ...changed, expectedTotal: now })).body;
    expect(after.amount).toBe(now);
    expect(after.orderId).not.toBe(before.orderId);
    expect((await paypalOrder({ attemptId: attempt })).body.orderId).not.toBe(after.orderId);
  });

  it("keeps the coupon that was typed, even when another one gives the same total", async () => {
    await coupon();
    await coupon({ code: "TWIN10" });
    const attempt = attemptId();
    await paypalOrder({ coupon: "SAMPLE10", attemptId: attempt });
    const { body } = await paypalOrder({ coupon: "TWIN10", attemptId: attempt });
    expect((await admin.getOrder(body.orderId))!.coupon!.code).toBe("TWIN10");
  });

  it("is honoured once opened, although the coupon has ended, been used up or been deleted since", async () => {
    const saved = await coupon({ maxUses: 1 });
    const opened = [(await card({ coupon: "SAMPLE10" })).body, (await card({ coupon: "SAMPLE10" })).body];
    const third = (await paypalOrder({ coupon: "SAMPLE10" })).body;
    for (const body of opened) expect((await confirm(redirectFor(body))).body.ok).toBe(true);
    expect(await uses()).toBe(2);
    expect((await card({ coupon: "SAMPLE10" })).body).toEqual({ error: "coupon_refused", reason: "used_up" });
    await admin.deleteCoupon(saved.id);
    paypal.approve(third.paypalOrderId);
    expect((await call(captureRoute, { paypalOrderId: third.paypalOrderId })).body.ok).toBe(true);
    expect((await admin.getOrder(third.orderId))!.coupon).toMatchObject({ code: "SAMPLE10" });
  });

  it("once per customer: by address whatever the case, until the order is cancelled", async () => {
    await coupon({ oncePerCustomer: true });
    const attempt = attemptId();
    const { orderId } = await payCard({ coupon: "SAMPLE10", attemptId: attempt });
    const again = { coupon: "SAMPLE10", customer: { ...customer, email: customer.email.toUpperCase() } };
    for (const reply of [await card(again), await paypalOrder(again)]) expect(reply.body).toEqual({ error: "coupon_refused", reason: "already_used" });
    // The buyer whose answer was lost is told of the order, not of the coupon.
    expect((await card({ ...again, attemptId: attempt })).body).toEqual({ error: "already_paid", orderId });
    expect((await card({ coupon: "SAMPLE10", customer: { ...customer, email: "other@example.test" } })).status).toBe(200);
    await admin.setCancelled(orderId, true);
    expect((await card(again)).status).toBe(200);
  });
});

describe("an order with nothing to pay", () => {
  const all = { code: "ALLFREE", value: 100 };

  it("is placed at once, with its e-mails, without an invoice or a payment", async () => {
    await coupon(all);
    const { status, body } = await free({ coupon: "ALLFREE" });
    expect({ status, body }).toEqual({
      status: 200,
      body: {
        ok: true, orderId: expect.stringMatching(/^SB/), confirmation: expect.stringMatching(/^[\w-]{32}$/),
        pickupCity: expect.any(String), pickupCityId: "Jerusalem", invoice: "skipped", email: "sent",
      },
    });
    expect(paypal.email.map(({ to }) => to)).toHaveLength(2);
    expect([paypal.invoice, paypal.sign]).toEqual([[], []]);
    expect(await admin.getOrder(body.orderId)).toMatchObject({ status: "paid", paidWith: "free", transactionId: null, total: 0, invoice: "skipped" });
    expect(await uses()).toBe(1);

    expect((await call(confirmationRoute, { confirmation: body.confirmation })).body).toEqual(body);
    for (const confirmation of [body.orderId, "A".repeat(32), null]) expect((await call(confirmationRoute, { confirmation })).status).toBe(404);
    expect(JSON.stringify(body)).not.toMatch(/Dana|example\.test/);

    expect(await admin.refund(body.orderId, 0)).toEqual({ ok: false, error: "no_transaction" });
    expect(await admin.recordPayment(body.orderId, { transactionId: "12345", sendDocuments: true })).toEqual({ ok: false, error: "already_paid" });
    expect((await admin.getStats({ preset: "today" }))!.current).toMatchObject({ revenue: 0, paidOrders: 1 });
    expect((await admin.setCancelled(body.orderId, true)).ok).toBe(true);
    expect(await uses()).toBe(0);
  });

  it("only when the server's own total is 0, and only on its own route", async () => {
    await coupon(all);
    for (const reply of [await card({ coupon: "ALLFREE", shipping: pickup }), await paypalOrder({ coupon: "ALLFREE", shipping: pickup })]) {
      expect(reply).toMatchObject({ status: 409, body: { error: "nothing_to_pay" } });
    }
    // The delivery stays to be paid.
    const home = checkout().shipping;
    expect((await free({ coupon: "ALLFREE", shipping: home })).body).toEqual({ error: "price_changed", amount: 35 });
    expect((await free({ coupon: "ALLFREE", shipping: home, expectedTotal: undefined })).body).toEqual({ error: "price_changed", amount: 35 });
    expect((await free()).body).toEqual({ error: "price_changed", amount: 2 * price });
    expect(await query("SELECT 1 FROM orders")).toEqual([]);
    expect(paypal.email).toEqual([]);
  });

  it("is one order for each attempt, even when asked five times at once", async () => {
    await coupon({ ...all, maxUses: 1, oncePerCustomer: true });
    const attempt = attemptId();
    const replies = await Promise.all(Array.from({ length: 5 }, () => free({ coupon: "ALLFREE", attemptId: attempt })));
    expect(new Set(replies.map(({ body }) => body.confirmation)).size).toBe(1);
    expect(replies.map(({ status }) => status)).toEqual(Array(5).fill(200));
    expect((await free({ coupon: "ALLFREE", attemptId: attempt })).body.orderId).toBe(replies[0].body.orderId);
    expect(await query("SELECT 1 FROM orders")).toHaveLength(1);
    expect(paypal.email).toHaveLength(2);
  });

  it.each([
    ["the last use", { maxUses: 1 }, "used_up", (i: number) => ({ ...customer, email: `buyer${i}@example.test` })],
    ["one buyer's only use", { oncePerCustomer: true }, "already_used", () => customer],
  ])("gives %s to one of five at once", async (_name, limit, reason, buyer) => {
    await coupon({ ...all, ...limit });
    const replies = await Promise.all(Array.from({ length: 5 }, (_, i) => free({ coupon: "ALLFREE", customer: buyer(i) })));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
    for (const { body } of replies.filter(({ status }) => status !== 200)) expect(body).toEqual({ error: "coupon_refused", reason });
    expect(await uses()).toBe(1);
  });

  it("stops a PayPal payment opened before it by the same buyer", async () => {
    await coupon(all);
    const attempt = attemptId();
    const opened = (await paypalOrder({ attemptId: attempt, shipping: pickup })).body;
    const { body } = await free({ coupon: "ALLFREE", attemptId: attempt });
    paypal.approve(opened.paypalOrderId);
    expect((await call(captureRoute, { paypalOrderId: opened.paypalOrderId })).body).toEqual({ ok: false, error: "already_paid", orderId: body.orderId });
    expect(paypal.captureCalls).toBe(0);
  });
});
