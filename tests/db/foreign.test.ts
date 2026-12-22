import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => ({ value: true }));
vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  get DOLLARS_OPEN() {
    return open.value;
  },
}));

import { GET as getCatalog } from "@/app/api/catalog/route";
import { POST as captureRoute } from "@/app/api/paypal/capture/route";
import { POST as createRoute } from "@/app/api/paypal/create-order/route";
import { adminService } from "@/lib/admin/service";
import { query } from "@/lib/db";
import { shopDate } from "@/lib/catalog/dates";
import { reportUnconfirmed } from "@/lib/orders/unconfirmed";
import { captureLogs, checkout, confirm, create, customer, redirectFor, useFakeEnv } from "../unit/payment/helpers";
import { KEYS, stubPayPal } from "./paypal-stub";

const post = (body: unknown) => new Request("http://shop.test/api", { method: "POST", body: JSON.stringify(body) });
const answer = async (res: Response) => ({ status: res.status, body: await res.json() });
const american = (over: Record<string, unknown> = {}) =>
  checkout({ shipping: { method: "home", country: "US" }, customer: { ...customer, zip: "10001" }, ...over });
const order = async (over: Record<string, unknown> = {}) =>
  answer(await createRoute(post(american({ currency: "USD", ...over }))));
const capture = async (paypalOrderId: string) => answer(await captureRoute(post({ paypalOrderId })));
const setRate = (rate: number) =>
  query(
    `INSERT INTO dollar_rate (rate, published_at) VALUES ($1, now())
     ON CONFLICT (only_row) DO UPDATE SET rate = $1, published_at = now(), jumped = false`,
    [rate],
  );
const detail = async (id: string) => (await adminService.getOrder(id))!;

let attempts = 0;
const newAttempt = () => `attempt-dollars-${++attempts}`;
let logs: string[];
let paypal: ReturnType<typeof stubPayPal>;

beforeEach(async () => {
  open.value = true;
  useFakeEnv();
  for (const [name, value] of Object.entries(KEYS)) vi.stubEnv(name, value);
  logs = captureLogs();
  paypal = stubPayPal();
  await query("DELETE FROM orders");
  await query("DELETE FROM unconfirmed_reports");
  await setRate(33_330);
});
afterEach(() => {
  expect(logs.join()).not.toMatch(/Dana|Testfield/);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Two machines, and the general or own delivery fee, in shekels. */
async function pay(over: Record<string, unknown> = {}) {
  const { body } = await order(over);
  paypal.approve(body.paypalOrderId);
  expect((await capture(body.paypalOrderId)).body.ok).toBe(true);
  return body as { orderId: string; paypalOrderId: string; amount: number; subtotal: number; shippingCost: number };
}

describe("an order in dollars", () => {
  it("rounds each price up, asks PayPal for dollars and keeps both values", async () => {
    const { status, body } = await order();
    expect(status).toBe(200);
    const kept = await detail(body.orderId);
    const [{ unitPrice, productId }] = kept.items;
    const unit = Math.ceil(unitPrice / 3.333);
    const shipping = Math.ceil(kept.shippingCost / 3.333);
    expect(body).toMatchObject({ currency: "USD", subtotal: 2 * unit, shippingCost: shipping, amount: 2 * unit + shipping });
    expect(kept.total).toBe(2 * unitPrice + kept.shippingCost);
    expect(kept.dollars).toEqual({
      unitPrices: { [productId]: unit }, shippingCost: shipping, subtotal: 2 * unit, total: 2 * unit + shipping,
      rate: 3.333, rateDate: expect.stringMatching(/^\d{4}-.*Z$/),
    });
    const [{ amount, items }] = (paypal.orders.get(body.paypalOrderId)!.sent as {
      purchase_units: { amount: unknown; items: unknown[] }[];
    }).purchase_units;
    const usd = (value: number) => ({ currency_code: "USD", value: value.toFixed(2) });
    expect(amount).toEqual({ ...usd(body.amount), breakdown: { item_total: usd(2 * unit), shipping: usd(shipping) } });
    expect(items).toMatchObject([{ quantity: "2", unit_amount: usd(unit) }]);
  });

  it("is paid only by the right amount of the right money", async () => {
    for (const amount of [{ currency_code: "ILS" }, { value: "1.00" }]) {
      const { body } = await order({ attemptId: newAttempt() });
      Object.assign(paypal.orders.get(body.paypalOrderId)!.unit.amount, amount);
      paypal.approve(body.paypalOrderId);
      expect((await capture(body.paypalOrderId)).body).toEqual({ ok: false, error: "unknown" });
      expect((await detail(body.orderId)).status).toBe("created");
    }
  });

  it("shows dollars in the e-mails, makes the invoice in dollars, and counts shekels in the dashboard", async () => {
    const { orderId, amount } = await pay();
    const kept = await detail(orderId);
    expect(kept).toMatchObject({ status: "paid", paidWith: "paypal", email: "sent", invoice: "sent" });
    expect(paypal.invoice).toMatchObject([{ CurrencyID: 29, payments: [{ Price: amount }] }]);
    expect(paypal.email).toHaveLength(2);
    for (const { html } of paypal.email) {
      expect(html).toContain(`>$${amount}<`);
      expect(html).not.toContain("₪");
    }
    const { current } = (await adminService.getStats({ preset: "today" }))!;
    expect(current.revenue).toBe(kept.total);
    expect(current.byProduct[0].revenue).toBe(kept.subtotal);
  });

  it("is refunded by its amount in dollars", async () => {
    const { orderId, amount } = await pay();
    const { total } = await detail(orderId);
    expect(await adminService.refund(orderId, total)).toEqual({ ok: false, error: "amount_mismatch" });
    expect(await adminService.refund(orderId, amount)).toMatchObject({ ok: true, how: "refunded" });
  });

  it("is listed to the shop in dollars when nobody paid it", async () => {
    const { body } = await order();
    await query("UPDATE orders SET created_at = now() - interval '3 hours'");
    await reportUnconfirmed();
    expect(paypal.email[0].html).toContain(`>$${body.amount}<`);
    expect(await query("SELECT 1 FROM unconfirmed_reports WHERE day = $1", [shopDate(new Date())])).toHaveLength(1);
  });
});

describe("dollars are not given", () => {
  const shekels = { status: 409, body: { error: "price_changed", amount: expect.any(Number) } };

  it("without a rate, while closed, by card or outside the United States", async () => {
    expect(await order({ shipping: { method: "home", country: "FR" } })).toEqual(shekels);
    expect(await create(american({ currency: "USD" }))).toEqual(shekels);
    await query("DELETE FROM dollar_rate");
    expect(await order()).toEqual(shekels);
    await setRate(33_330);
    open.value = false;
    expect(await order()).toEqual(shekels);
    expect(await order({ currency: "EUR" })).toEqual({ status: 400, body: { error: "invalid_request" } });
    expect(paypal.orders.size).toBe(0);
  });

  it("to a buyer who did not ask for them", async () => {
    expect((await order({ currency: undefined })).body.currency).toBe("ILS");
    expect((await create(american())).body.currency).toBe("ILS");
  });

  it("at a total the buyer has not seen", async () => {
    const { body } = await order();
    expect((await order({ expectedTotal: body.amount })).status).toBe(200);
    expect(await order({ expectedTotal: body.amount - 1 })).toEqual({
      status: 409, body: { error: "price_changed", amount: body.amount, currency: "USD" },
    });
  });

  it("in the catalogue, unless PayPal and the rate are there", async () => {
    const rate = async () => (await (await getCatalog()).json()).dollarRate;
    expect(await rate()).toEqual({ tenThousandths: 33_330 });
    vi.stubEnv("PAYPAL_CLIENT_ID", "");
    expect(await rate()).toBeNull();
    vi.stubEnv("PAYPAL_CLIENT_ID", KEYS.PAYPAL_CLIENT_ID);
    open.value = false;
    expect(await rate()).toBeNull();
  });
});

describe("the card in shekels and PayPal in dollars", () => {
  it("share one order, and the dollars follow the payment that stays", async () => {
    const attemptId = newAttempt();
    const card = await create(american({ attemptId }));
    const { body } = await order({ attemptId });
    expect(body.orderId).toBe(card.body.orderId);
    const id = body.orderId;

    await confirm(redirectFor(card.body, { id: "406000001" }));
    expect(await detail(id)).toMatchObject({ paidWith: "hyp", dollars: null, invoice: "sent" });
    paypal.approve(body.paypalOrderId);
    // PayPal's own notification can still bring a payment made in another tab.
    const kept = paypal.orders.get(body.paypalOrderId)!;
    Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTURESECOND", status: "COMPLETED", amount: kept.unit.amount }] });
    await capture(body.paypalOrderId);
    expect(await detail(id)).toMatchObject({
      paidWith: "hyp", dollars: null,
      secondPayment: { with: "paypal", outcome: null, charged: { currency: "USD", total: body.amount } },
    });

    await adminService.settleSecondPayment(id, { transactionId: "406000001", outcome: "given_back" });
    const settled = await detail(id);
    expect(settled).toMatchObject({
      paidWith: "paypal", dollars: { total: body.amount },
      secondPayment: { with: "hyp", charged: { currency: "ILS", total: settled.total } },
    });
    expect(await adminService.refund(id, body.amount)).toMatchObject({ ok: true });
  });

  it("goes back to shekels when the PayPal payment was the one given back", async () => {
    const { orderId, paypalOrderId } = await pay({ attemptId: newAttempt() });
    await adminService.recordPayment(orderId, { transactionId: "406000002", sendDocuments: false });
    await adminService.settleSecondPayment(orderId, { transactionId: `CAPTURE${paypalOrderId}`, outcome: "given_back" });
    const kept = await detail(orderId);
    expect(kept).toMatchObject({ paidWith: "hyp", dollars: null });
    expect(await adminService.refund(orderId, kept.total)).toMatchObject({ ok: true });
    expect(paypal.cancel).toHaveLength(1);
  });

  it("sends shekels when the owner records a card on an unpaid order in dollars", async () => {
    const { body } = await order({ attemptId: newAttempt() });
    expect(await adminService.recordPayment(body.orderId, { transactionId: "406000003", sendDocuments: true })).toMatchObject({
      ok: true, invoice: "sent", email: "sent",
    });
    expect(paypal.email[0].html).toContain("₪");
    expect(paypal.email[0].html).not.toContain(`$${body.amount}`);
  });
});

it("opens a new payment when the rate changes the prices, and never takes the old one", async () => {
  const attemptId = newAttempt();
  const first = (await order({ attemptId })).body;
  expect((await order({ attemptId })).body).toEqual(first);
  await setRate(33_331);
  expect((await order({ attemptId })).body).toEqual(first);
  await setRate(30_500);
  const second = (await order({ attemptId })).body;
  expect(second.orderId).toBe(first.orderId);
  expect(second.paypalOrderId).not.toBe(first.paypalOrderId);
  expect(second.amount).toBeGreaterThan(first.amount);

  paypal.approve(first.paypalOrderId);
  expect((await capture(first.paypalOrderId)).body).toEqual({ ok: false, error: "not_completed" });
  expect(paypal.captureCalls).toBe(0);
  paypal.approve(second.paypalOrderId);
  expect((await capture(second.paypalOrderId)).body.ok).toBe(true);
  expect((await detail(first.orderId)).dollars!.total).toBe(second.amount);
  // Back to shekels in the same attempt: another payment again, not the same one in dollars.
  const other = newAttempt();
  const usd = (await order({ attemptId: other })).body;
  const ils = (await order({ attemptId: other, currency: "ILS" })).body;
  expect(ils).toMatchObject({ orderId: usd.orderId, currency: "ILS" });
  expect(ils.paypalOrderId).not.toBe(usd.paypalOrderId);
  expect((await detail(usd.orderId)).dollars).toBeNull();
});

it("never answers dollars with a payment that another click opened in shekels", async () => {
  const attemptId = newAttempt();
  const real = globalThis.fetch;
  let other: Awaited<ReturnType<typeof order>> | undefined;
  let started = false;
  // The second click starts and ends while PayPal is still answering the first.
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (!started && input.endsWith("/v2/checkout/orders")) {
      started = true;
      other = await order({ attemptId, currency: "ILS" });
    }
    return real(input, init);
  });
  expect(await order({ attemptId })).toEqual({ status: 502, body: { error: "payment_unavailable" } });
  expect(other).toMatchObject({ status: 200, body: { currency: "ILS" } });
  expect((await detail(other!.body.orderId)).dollars).toBeNull();
  expect((await order({ attemptId })).body.currency).toBe("USD");
});
