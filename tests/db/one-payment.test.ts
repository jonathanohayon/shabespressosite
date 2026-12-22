import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  ONLINE_PAYMENT_OPEN: true,
  FOREIGN_OPEN: { USD: true, EUR: false },
}));

import { POST as captureRoute } from "@/app/api/paypal/capture/route";
import { POST as createRoute } from "@/app/api/paypal/create-order/route";
import { adminService } from "@/lib/admin/service";
import { query, transaction } from "@/lib/db";
import { checkOpenPayPal } from "@/lib/orders/paypal";
import { beginCapture } from "@/lib/orders/store";
import { captureLogs, checkout, confirm, create, customer, redirectFor, useFakeEnv } from "../unit/payment/helpers";
import { KEYS, stubPayPal } from "./paypal-stub";

const post = (body: unknown) => new Request("http://shop.test/api", { method: "POST", body: JSON.stringify(body) });
const answer = async (res: Response) => ({ status: res.status, body: await res.json() });
const capture = async ({ paypalOrderId }: Opened) => answer(await captureRoute(post({ paypalOrderId })));
const unclear = { status: 502, body: { ok: false, error: "unknown" } };
const alreadyPaid = (orderId: string) => ({ status: 409, body: { ok: false, error: "already_paid", orderId } });

type Opened = { orderId: string; paypalOrderId: string };
let attempts = 0;
let paypal: ReturnType<typeof stubPayPal>;
beforeEach(async () => {
  useFakeEnv();
  for (const [name, value] of Object.entries(KEYS)) vi.stubEnv(name, value);
  captureLogs();
  paypal = stubPayPal();
  await query("DELETE FROM orders");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const newAttempt = () => `attempt-once-${++attempts}`;
const moved = { ...customer, address: "2 Sample Street" };
/** Approved by the buyer in PayPal's window. */
async function open(attemptId: string, over: object = {}): Promise<Opened> {
  const { body } = await answer(await createRoute(post(checkout({ attemptId, ...over }))));
  paypal.approve(body.paypalOrderId);
  return body;
}
/** One purchase, whose address changed: two orders, two PayPal windows. */
async function twoWindows() {
  const attemptId = newAttempt();
  const [first, second] = [await open(attemptId), await open(attemptId, { customer: moved })];
  expect(second.orderId).not.toBe(first.orderId);
  return { attemptId, first, second };
}
const later = () => query("UPDATE paypal_captures SET at = at - interval '4 minutes'");
const running = () => query("SELECT order_id FROM paypal_captures");
const taken = () => [...paypal.orders.values()].filter((order) => order.captures.length).length;

it("takes the money of one window only, one after the other", async () => {
  const { first, second } = await twoWindows();
  expect((await capture(second)).body.ok).toBe(true);
  expect(await capture(first)).toEqual(alreadyPaid(second.orderId));
  expect(paypal.captureCalls).toBe(1);
  expect(await running()).toEqual([]);
});

it("takes the money of one window only, at the same moment", async () => {
  // Without open connections, the first request ends before the other starts.
  await Promise.all(Array.from({ length: 5 }, () => query("SELECT pg_sleep(0.05)")));
  for (let i = 0; i < 25; i++) {
    const { first, second } = await twoWindows();
    const before = taken();
    const results = await Promise.all([capture(first), capture(second)]);
    expect(taken()).toBe(before + 1);
    expect(results.filter(({ body }) => body.ok)).toHaveLength(1);
    // The other one hears at once, or on "Check again", that it is paid.
    const refused = results[0].body.ok ? second : first;
    expect(await capture(refused)).toEqual(alreadyPaid(refused === first ? second.orderId : first.orderId));
  }
});

it("holds no database transaction while PayPal is asked", async () => {
  const { first } = await twoWindows();
  const real = globalThis.fetch;
  const open: number[] = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (input.endsWith("/capture")) {
      const [{ n }] = await query<{ n: number }>("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state LIKE 'idle in transaction%'");
      open.push(n);
    }
    return real(input, init);
  });
  expect((await capture(first)).body.ok).toBe(true);
  expect(open).toEqual([0]);
});

it("takes nothing for the second window until the first is clear", async () => {
  const { first, second } = await twoWindows();
  paypal.mode = "silent";
  expect(await capture(first)).toEqual(unclear);
  paypal.mode = "COMPLETED";
  expect(await capture(second)).toEqual(unclear);
  expect(paypal.captureCalls).toBe(1);

  // PayPal had taken the money after all: "Check again" finds it.
  const kept = paypal.orders.get(first.paypalOrderId)!;
  Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTURELATE", status: "COMPLETED", amount: kept.unit.amount }] });
  expect(await capture(second)).toEqual(alreadyPaid(first.orderId));
  expect(await adminService.getOrder(first.orderId)).toMatchObject({ status: "paid", invoice: "sent" });
  expect(paypal.captureCalls).toBe(1);
});

it("lets the buyer pay a few minutes later when PayPal had taken nothing", async () => {
  const { first, second } = await twoWindows();
  paypal.mode = "silent";
  await capture(first);
  paypal.mode = "COMPLETED";
  await later();
  paypal.readable = false; // PayPal itself has to say so
  expect(await capture(second)).toEqual(unclear);
  paypal.readable = true;
  expect((await capture(second)).body).toMatchObject({ ok: true, orderId: second.orderId });
  expect(taken()).toBe(1);
});

it("never frees the second window while PayPal holds the first payment", async () => {
  const { first, second } = await twoWindows();
  paypal.mode = "PENDING";
  expect(await capture(first)).toEqual(unclear);
  paypal.mode = "COMPLETED";
  await later();
  await checkOpenPayPal();
  expect(await capture(second)).toEqual(unclear);
  paypal.setCapture(first.paypalOrderId, { status: "DECLINED" });
  expect((await capture(second)).body.ok).toBe(true);
});

it("is settled by the hourly check when the buyer has left", async () => {
  const [lost, none] = [await twoWindows(), await twoWindows()];
  paypal.mode = "silent";
  await capture(lost.first);
  await capture(none.first);
  const kept = paypal.orders.get(lost.first.paypalOrderId)!;
  Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTUREHOUR", status: "COMPLETED", amount: kept.unit.amount }] });
  await checkOpenPayPal();
  expect(await running()).toHaveLength(2); // still within a few minutes
  await later();
  await checkOpenPayPal();
  expect(await running().then((rows) => rows.length)).toBeLessThanOrEqual(1);
  await checkOpenPayPal();
  expect(await running()).toEqual([]);
  expect((await adminService.getOrder(lost.first.orderId))!.status).toBe("paid");
  expect((await adminService.getOrder(none.first.orderId))!.status).toBe("created");
});

it("looks up the payment it asked for, even if the order has a newer one", async () => {
  const { first, second } = await twoWindows();
  paypal.mode = "silent";
  await capture(first);
  paypal.mode = "COMPLETED";
  const kept = paypal.orders.get(first.paypalOrderId)!;
  Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTUREOLD", status: "COMPLETED", amount: kept.unit.amount }] });
  const newer = await open(newAttempt());
  await query("UPDATE orders SET paypal_order_id = NULL WHERE id = $1", [newer.orderId]);
  await query("UPDATE orders SET paypal_order_id = $2 WHERE id = $1", [first.orderId, newer.paypalOrderId]);
  await later();
  expect(await capture(second)).toEqual(alreadyPaid(first.orderId));
});

it("takes nothing when the other order was paid by card, or recorded by hand", async () => {
  const attemptId = newAttempt();
  const card = await create(checkout({ attemptId }));
  const window = await open(attemptId, { customer: moved });
  await confirm(redirectFor(card.body, { id: "407000001" }));
  expect(await capture(window)).toEqual(alreadyPaid(card.body.orderId));

  const { first, second } = await twoWindows();
  await adminService.recordPayment(first.orderId, { transactionId: "407000002", sendDocuments: false });
  expect(await capture(second)).toEqual(alreadyPaid(first.orderId));
  expect(paypal.captureCalls).toBe(0);
});

it("sells again once the paid order was refunded, and leaves other purchases alone", async () => {
  const { first, second } = await twoWindows();
  const [stranger, other] = [await open(newAttempt()), await twoWindows()];
  paypal.mode = "silent";
  await capture(other.first);
  paypal.mode = "COMPLETED";
  expect((await capture(stranger)).body.ok).toBe(true);
  expect((await capture(first)).body.ok).toBe(true);
  await query("UPDATE orders SET refund = 'refunded', refund_how = 'refunded' WHERE id = $1", [first.orderId]);
  expect((await capture(second)).body.ok).toBe(true);
});

/** One order, whose price in dollars moves with the rate: PayPal's number is then replaced. */
const setRate = (rate: number) =>
  query(
    `INSERT INTO exchange_rates (currency, rate, published_at) VALUES ('USD', $1, now())
     ON CONFLICT (currency) DO UPDATE SET rate = $1, published_at = now(), jumped = false`,
    [rate],
  );
const american = { currency: "USD", shipping: { method: "home", country: "US" }, customer: { ...customer, zip: "10001" } };
const reopen = async (attemptId: string) => answer(await createRoute(post(checkout({ attemptId, ...american }))));

it("gives no new payment at another rate while the first is unclear", async () => {
  await setRate(33_330);
  const attemptId = newAttempt();
  const first = await open(attemptId, american);
  paypal.mode = "silent";
  expect(await capture(first)).toEqual(unclear);
  paypal.mode = "COMPLETED";
  await setRate(30_000);
  expect(await reopen(attemptId)).toEqual({ status: 502, body: { error: "payment_unavailable" } });

  // PayPal had taken the money: it still matches the order, at the first rate.
  const kept = paypal.orders.get(first.paypalOrderId)!;
  Object.assign(kept, { status: "COMPLETED", captures: [{ id: "CAPTURERATE", status: "COMPLETED", amount: kept.unit.amount }] });
  expect(await reopen(attemptId)).toEqual({ status: 409, body: { error: "already_paid", orderId: first.orderId } });
  expect((await adminService.getOrder(first.orderId))!.foreign!.total.toFixed(2)).toBe(kept.unit.amount.value);
});

it("gives one a few minutes later when PayPal had taken nothing, and the old window takes nothing", async () => {
  await setRate(33_330);
  const attemptId = newAttempt();
  const first = await open(attemptId, american);
  paypal.mode = "silent";
  await capture(first);
  paypal.mode = "COMPLETED";
  await setRate(30_000);
  await later();
  const second = await open(attemptId, american);
  expect(second.orderId).toBe(first.orderId);
  expect(second.paypalOrderId).not.toBe(first.paypalOrderId);
  expect((await capture(first)).body).toEqual({ ok: false, error: "not_completed" });
  expect((await capture(second)).body.ok).toBe(true);
  expect(taken()).toBe(1);
});

it("never captures two payments of one order, whichever way the new one came", async () => {
  const { first } = await twoWindows();
  paypal.mode = "silent";
  await capture(first);
  paypal.mode = "COMPLETED";
  const newer = (await twoWindows()).first.paypalOrderId;
  await query("UPDATE orders SET paypal_order_id = NULL WHERE paypal_order_id = $1", [newer]);
  await query("UPDATE orders SET paypal_order_id = $2 WHERE id = $1", [first.orderId, newer]);
  expect(await capture({ orderId: first.orderId, paypalOrderId: newer })).toEqual(unclear);
  expect(taken()).toBe(0);
  // A request that read the order before its payment was replaced.
  await query("DELETE FROM paypal_captures");
  expect(await beginCapture(first.orderId, first.paypalOrderId)).toEqual({ state: "replaced" });
});

it("replaces a payment or captures it, never both, at the same moment", async () => {
  await Promise.all(Array.from({ length: 5 }, () => query("SELECT pg_sleep(0.05)")));
  for (let i = 0; i < 25; i++) {
    await setRate(33_330);
    const attemptId = newAttempt();
    const first = await open(attemptId, american);
    await setRate(30_000);
    const before = taken();
    const [, reopened] = await Promise.all([capture(first), reopen(attemptId)]);
    if (reopened.status === 200) {
      paypal.approve(reopened.body.paypalOrderId);
      await capture(reopened.body);
    }
    expect(taken()).toBe(before + 1);
    const kept = (await adminService.getOrder(first.orderId))!;
    const money = [...paypal.orders.values()].find((order) => order.captures[0]?.id === kept.transactionId)!;
    expect(kept.foreign!.total.toFixed(2)).toBe(money.unit.amount.value);
  }
});

it("does not replace a payment whose capture starts at that very moment", async () => {
  await setRate(33_330);
  const attemptId = newAttempt();
  const first = await open(attemptId, american);
  await setRate(30_000);
  let reopened!: ReturnType<typeof reopen>;
  // What `beginCapture` does, stopped halfway until the other request waits for it.
  await transaction(async (client) => {
    await client.query("SELECT 1 FROM orders WHERE id = $1 FOR UPDATE", [first.orderId]);
    reopened = reopen(attemptId);
    await vi.waitFor(async () => {
      const waiting = await query("SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'");
      expect(waiting).toHaveLength(1);
    }, 5_000);
    await client.query("INSERT INTO paypal_captures (order_id, paypal_order_id) VALUES ($1, $2)", [first.orderId, first.paypalOrderId]);
  });
  expect(await reopened).toEqual({ status: 502, body: { error: "payment_unavailable" } });
  expect(await query("SELECT paypal_order_id FROM orders WHERE id = $1", [first.orderId])).toEqual([{ paypal_order_id: first.paypalOrderId }]);
});
