import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => ({ USD: true, EUR: true }));
vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  FOREIGN_OPEN: open,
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
const french = (over: Record<string, unknown> = {}) =>
  order({ currency: "EUR", shipping: { method: "home", country: "FR" }, ...over });
const setRate = (rate: number, currency = "USD") =>
  query(
    `INSERT INTO exchange_rates (currency, rate, published_at) VALUES ($1, $2, now())
     ON CONFLICT (currency) DO UPDATE SET rate = $2, published_at = now(), jumped = false`,
    [currency, rate],
  );
const detail = async (id: string) => (await adminService.getOrder(id))!;

let attempts = 0;
const newAttempt = () => `attempt-dollars-${++attempts}`;
let logs: string[];
let paypal: ReturnType<typeof stubPayPal>;

beforeEach(async () => {
  Object.assign(open, { USD: true, EUR: true });
  useFakeEnv();
  for (const [name, value] of Object.entries(KEYS)) vi.stubEnv(name, value);
  logs = captureLogs();
  paypal = stubPayPal();
  await query("DELETE FROM orders");
  await query("DELETE FROM unconfirmed_reports");
  await setRate(33_330);
  await setRate(35_651, "EUR");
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
    expect(kept.foreign).toEqual({
      currency: "USD",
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

  it("without a rate, while closed, by card or for a delivery in Israel", async () => {
    for (const shipping of [{ method: "home", country: "IL" }, { method: "pickup", city: "Jerusalem" }]) {
      for (const currency of ["USD", "EUR"]) expect(await order({ shipping, currency })).toEqual(shekels);
    }
    expect(await create(american({ currency: "USD" }))).toEqual(shekels);
    await query("DELETE FROM exchange_rates");
    expect(await order()).toEqual(shekels);
    await setRate(33_330);
    open.USD = false;
    expect(await order()).toEqual(shekels);
    expect(await order({ currency: "GBP" })).toEqual({ status: 400, body: { error: "invalid_request" } });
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

  it("in the catalogue, unless PayPal and the rate are there; prices are shown in them all the same", async () => {
    const catalog = async () => {
      const { rates, displayRates } = await (await getCatalog()).json();
      return { rates, displayRates };
    };
    const [dollar, euro] = [{ tenThousandths: 33_330 }, { tenThousandths: 35_651 }];
    const displayRates = { USD: dollar, EUR: euro };
    const none = { USD: null, EUR: null };
    expect(await catalog()).toEqual({ rates: displayRates, displayRates });
    vi.stubEnv("PAYPAL_CLIENT_ID", "");
    expect(await catalog()).toEqual({ rates: none, displayRates });
    vi.stubEnv("PAYPAL_CLIENT_ID", KEYS.PAYPAL_CLIENT_ID);
    open.USD = false;
    expect(await catalog()).toEqual({ rates: { USD: null, EUR: euro }, displayRates });
    open.EUR = false;
    expect(await catalog()).toEqual({ rates: none, displayRates });
    await query("UPDATE exchange_rates SET jumped = true WHERE currency = 'USD'");
    await query("UPDATE exchange_rates SET published_at = now() - interval '8 days' WHERE currency = 'EUR'");
    expect(await catalog()).toEqual({ rates: none, displayRates: none });
  });
});

describe("while dollars and euros are closed, as on the live shop", () => {
  beforeEach(() => void Object.assign(open, { USD: false, EUR: false }));

  it("a page from before the choice of currency orders in shekels, in Israel and abroad", async () => {
    for (const shipping of [{ method: "home", country: "FR" }, { method: "home", country: "US" }, { method: "home", country: "IL" }]) {
      const request = american({ shipping, attemptId: newAttempt() });
      expect(request).not.toHaveProperty("currency");
      const { status, body } = await answer(await createRoute(post(request)));
      expect(status).toBe(200);
      const kept = await detail(body.orderId);
      expect(kept.foreign).toBeNull();
      expect(body).toMatchObject({ currency: "ILS", amount: kept.total, subtotal: kept.subtotal, shippingCost: kept.shippingCost });
      expect(paypal.orders.get(body.paypalOrderId)!.unit.amount).toMatchObject({ currency_code: "ILS", value: kept.total.toFixed(2) });
      // The total it had on screen is still the one compared.
      expect((await order({ ...request, currency: undefined, expectedTotal: kept.total })).status).toBe(200);
      expect((await create({ ...request, attemptId: newAttempt(), expectedTotal: kept.total })).body).toMatchObject({
        currency: "ILS", amount: kept.total,
      });
    }
  });

  it("a chosen currency is refused with the total in shekels, and nothing is opened", async () => {
    const { body } = await order({ currency: "ILS" });
    paypal.orders.clear();
    for (const currency of ["USD", "EUR"]) {
      expect(await order({ currency, expectedTotal: 1 })).toEqual({ status: 409, body: { error: "price_changed", amount: body.amount } });
    }
    expect(paypal.orders.size).toBe(0);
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
    expect(await detail(id)).toMatchObject({ paidWith: "hyp", foreign: null, invoice: "sent" });
    paypal.approve(body.paypalOrderId);
    // PayPal's own notification can still bring a payment made in another tab.
    const kept = paypal.orders.get(body.paypalOrderId)!;
    Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTURESECOND", status: "COMPLETED", amount: kept.unit.amount }] });
    await capture(body.paypalOrderId);
    expect(await detail(id)).toMatchObject({
      paidWith: "hyp", foreign: null,
      secondPayment: { with: "paypal", outcome: null, charged: { currency: "USD", total: body.amount } },
    });

    await adminService.settleSecondPayment(id, { transactionId: "406000001", outcome: "given_back" });
    const settled = await detail(id);
    expect(settled).toMatchObject({
      paidWith: "paypal", foreign: { currency: "USD", total: body.amount },
      secondPayment: { with: "hyp", charged: { currency: "ILS", total: settled.total } },
    });
    expect(await adminService.refund(id, body.amount)).toMatchObject({ ok: true });
  });

  it("goes back to shekels when the PayPal payment was the one given back", async () => {
    const { orderId, paypalOrderId } = await pay({ attemptId: newAttempt() });
    await adminService.recordPayment(orderId, { transactionId: "406000002", sendDocuments: false });
    await adminService.settleSecondPayment(orderId, { transactionId: `CAPTURE${paypalOrderId}`, outcome: "given_back" });
    const kept = await detail(orderId);
    expect(kept).toMatchObject({ paidWith: "hyp", foreign: null });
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
  expect((await detail(first.orderId)).foreign!.total).toBe(second.amount);
  // Back to shekels in the same attempt: another payment again, not the same one in dollars.
  const other = newAttempt();
  const usd = (await order({ attemptId: other })).body;
  const ils = (await order({ attemptId: other, currency: "ILS" })).body;
  expect(ils).toMatchObject({ orderId: usd.orderId, currency: "ILS" });
  expect(ils.paypalOrderId).not.toBe(usd.paypalOrderId);
  expect((await detail(usd.orderId)).foreign).toBeNull();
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
  expect((await detail(other!.body.orderId)).foreign).toBeNull();
  expect((await order({ attemptId })).body.currency).toBe("USD");
});

describe("euros", () => {
  it("follow the same path: PayPal, e-mails, invoice, refund", async () => {
    const { body } = await french();
    const kept = await detail(body.orderId);
    const total = 2 * Math.ceil(kept.items[0].unitPrice / 3.5651) + Math.ceil(kept.shippingCost / 3.5651);
    expect(body).toMatchObject({ currency: "EUR", amount: total });
    expect(kept.foreign).toMatchObject({ currency: "EUR", total, rate: 3.5651 });
    expect(paypal.orders.get(body.paypalOrderId)!.unit.amount).toMatchObject({ currency_code: "EUR", value: total.toFixed(2) });

    paypal.approve(body.paypalOrderId);
    expect((await capture(body.paypalOrderId)).body.ok).toBe(true);
    expect(paypal.invoice).toMatchObject([{ CurrencyID: 9, ExchangeRate: 3.5651, payments: [{ Price: total }] }]);
    for (const { html } of paypal.email) {
      expect(html).toContain(`>${total}\u00a0€<`); // the French way
      expect(html).not.toMatch(/[₪$]\d/);
    }
    expect(await adminService.refund(body.orderId, kept.total)).toEqual({ ok: false, error: "amount_mismatch" });
    expect(await adminService.refund(body.orderId, total)).toMatchObject({ ok: true, how: "refunded" });
  });

  it("have a switch of their own", async () => {
    open.EUR = false;
    expect(await french()).toEqual({ status: 409, body: { error: "price_changed", amount: expect.any(Number) } });
    expect((await order()).body.currency).toBe("USD");
  });
});

describe("the buyer decides the money, whatever the country abroad", () => {
  it("and pays the server's amount in it", async () => {
    for (const country of ["FR", "US", "GB"]) {
      for (const [currency, rate] of [["USD", 3.333], ["EUR", 3.5651]] as const) {
        const { status, body } = await order({ currency, shipping: { method: "home", country }, attemptId: newAttempt() });
        const kept = await detail(body.orderId);
        const amount = 2 * Math.ceil(kept.items[0].unitPrice / rate) + Math.ceil(kept.shippingCost / rate);
        expect({ status, currency: body.currency, amount: body.amount }).toEqual({ status: 200, currency, amount });
        expect(paypal.orders.get(body.paypalOrderId)!.unit.amount).toMatchObject({ currency_code: currency, value: amount.toFixed(2) });
      }
    }
  });

  it("a total seen in the other money is refused with the right amount", async () => {
    const dollars = (await order()).body.amount;
    const euros = (await order({ currency: "EUR" })).body.amount;
    expect(euros).not.toBe(dollars);
    paypal.orders.clear();
    expect(await order({ currency: "EUR", expectedTotal: dollars })).toEqual({
      status: 409, body: { error: "price_changed", amount: euros, currency: "EUR" },
    });
    expect(paypal.orders.size).toBe(0);
  });

  it("never gives one open currency for the other, closed", async () => {
    open.EUR = false;
    expect(await order({ currency: "EUR" })).toEqual({ status: 409, body: { error: "price_changed", amount: expect.any(Number) } });
    expect(paypal.orders.size).toBe(0);
  });

  it("and the same numbers in another money are another payment", async () => {
    // At one rate for both, only the currency tells $ from €.
    await setRate(33_330, "EUR");
    const attemptId = newAttempt();
    const dollars = (await order({ attemptId })).body;
    const euros = (await order({ attemptId, currency: "EUR" })).body;
    expect(euros).toMatchObject({ orderId: dollars.orderId, amount: dollars.amount, currency: "EUR" });
    expect(euros.paypalOrderId).not.toBe(dollars.paypalOrderId);
  });

  it("and a buyer who moves from the United States to France gets a payment in euros", async () => {
    const attemptId = newAttempt();
    const first = (await order({ attemptId })).body;
    const second = (await french({ attemptId })).body;
    expect(second.currency).toBe("EUR");
    expect(second.paypalOrderId).not.toBe(first.paypalOrderId);
    paypal.approve(second.paypalOrderId);
    expect((await capture(second.paypalOrderId)).body.ok).toBe(true);
    expect((await detail(second.orderId)).foreign).toMatchObject({ currency: "EUR", total: second.amount });
    expect((await detail(first.orderId)).status).toBe("created");
  });
});
