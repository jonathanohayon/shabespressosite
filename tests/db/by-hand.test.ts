import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { POST as paymentRoute } from "@/app/api/admin/orders/[id]/payment/route";
import { POST as outcomeRoute } from "@/app/api/admin/orders/[id]/refund/outcome/route";
import { POST as refundRoute } from "@/app/api/admin/orders/[id]/refund/route";
import { adminService as admin } from "@/lib/admin/service";
import { query } from "@/lib/db";
import {
  FAKE, captureLogs, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

const HYP_ID = "408941655";
let logs: string[];

beforeEach(async () => {
  session.open = true;
  useFakeEnv();
  logs = captureLogs();
  await query("DELETE FROM orders");
  await query("DELETE FROM shop_history");
});
afterEach(() => {
  const written = logs.join("\n");
  for (const secret of [...Object.values(FAKE), ...Object.values(customer), HYP_ID, "http"]) {
    expect(written).not.toContain(secret);
  }
  vi.restoreAllMocks();
});

async function unpaid() {
  stubProviders();
  const { body } = await create();
  return body as { orderId: string; amount: number };
}
async function recorded(sendDocuments = false, transactionId = HYP_ID) {
  const order = await unpaid();
  expect(await admin.recordPayment(order.orderId, { transactionId, sendDocuments })).toMatchObject({ ok: true });
  return order;
}
const history = async (id: string) =>
  (await admin.listAudit(`order:${id}`)).map(({ field, oldValue, newValue }) => [field, oldValue, newValue]);
const text = (body: string) => () => new Response(body);
const none = { sign: [], verify: [], cancel: [], refund: [], invoice: [], hypInvoice: [], email: [] };

describe("recording a payment", () => {
  it("pays the order and sends everything once, whatever arrives together", async () => {
    const { orderId, amount } = await unpaid();
    const calls = stubProviders();
    const request = { transactionId: HYP_ID, sendDocuments: true };
    const results = await Promise.all([1, 2, 3].map(() => admin.recordPayment(orderId, request)));
    expect(results.filter((r) => r.ok)).toEqual([{ ok: true, invoice: "sent", email: "sent" }]);
    expect(results.filter((r) => !r.ok)).toEqual(Array(2).fill({ ok: false, error: "already_paid" }));
    expect(calls.invoice).toHaveLength(1);
    expect(calls.email).toHaveLength(2); // the buyer and the shop
    expect(await admin.getOrder(orderId)).toMatchObject({ status: "paid", total: amount, transactionId: HYP_ID });
    expect(await history(orderId)).toEqual([["paid", false, true]]);

    // The buyer comes back after all.
    expect((await confirm(redirectFor({ orderId, amount }, { id: HYP_ID }))).body).toMatchObject({ ok: true });
    expect(calls.invoice).toHaveLength(1);
  });

  it("can send nothing, and then nothing can be sent later", async () => {
    const { orderId } = await unpaid();
    const calls = stubProviders();
    expect(await admin.recordPayment(orderId, { transactionId: HYP_ID, sendDocuments: false })).toEqual({
      ok: true, invoice: "skipped", email: "skipped",
    });
    for (const what of ["invoice", "email"] as const) {
      expect(await admin.retry(orderId, { what, confirmedNotSent: true })).toEqual({ ok: false, error: "not_retryable" });
    }
    expect(calls).toEqual(none);
    expect((await admin.listOrders({ needsAttention: true })).orders).toEqual([]);
  });

  it("takes a transaction once, and only one that looks like Hyp's", async () => {
    await recorded();
    const { orderId } = await unpaid();
    const calls = stubProviders();
    const record = (transactionId: string) => admin.recordPayment(orderId, { transactionId, sendDocuments: true });
    expect(await record(HYP_ID)).toEqual({ ok: false, error: "transaction_used" });
    for (const bad of ["", "12", "0123456", "12345a", " 1234567", "1&Amount=1", "1".repeat(16)]) {
      expect(await record(bad)).toEqual({ ok: false, error: "invalid_transaction" });
    }
    expect(await admin.recordPayment("nope", { transactionId: "99999", sendDocuments: true })).toEqual({
      ok: false, error: "not_found",
    });
    expect(await admin.getOrder(orderId)).toMatchObject({ status: "created", transactionId: null });
    expect(await history(orderId)).toEqual([]);
    expect(calls).toEqual(none);
  });

  it("sends nothing for a buyer whose details were deleted", async () => {
    const { orderId } = await unpaid();
    await query("UPDATE orders SET customer = NULL");
    expect(await admin.recordPayment(orderId, { transactionId: HYP_ID, sendDocuments: true })).toEqual({
      ok: false, error: "invalid_request",
    });
    expect(await admin.recordPayment(orderId, { transactionId: HYP_ID, sendDocuments: false })).toMatchObject({ ok: true });
  });
});

describe("refunding", () => {
  const revenue = async () => (await admin.getStats({ preset: "today" }))!.current.revenue;

  it("undoes the payment, asking Hyp once however many requests arrive", async () => {
    const { orderId, amount } = await recorded(true);
    expect(await revenue()).toBe(amount);
    // Hyp is slow, so that all the requests are there at the same moment.
    const calls = stubProviders({
      cancel: async () => {
        await new Promise((done) => setTimeout(done, 200));
        return new Response(`TransId=${HYP_ID}&CCode=0&Hesh=EZ&ReversalStatus=777`);
      },
    });
    const results = await Promise.all(Array.from({ length: 8 }, () => admin.refund(orderId, amount)));
    expect(results.filter((r) => r.ok)).toEqual([{ ok: true, refundedAt: expect.any(String), how: "cancelled" }]);
    expect(results.filter((r) => !r.ok)).toEqual(Array(7).fill({ ok: false, error: "in_progress" }));
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "already_refunded" });

    expect(calls).toEqual({
      ...none,
      cancel: [{ action: "CancelTrans", TransId: HYP_ID, Masof: FAKE.HYP_TERMINAL, PassP: FAKE.HYP_PASSP }],
    });
    expect(await admin.getOrder(orderId)).toMatchObject({
      status: "paid", cancelledAt: null, refund: "refunded", refundHow: "cancelled", refundTransactionId: null,
    });
    expect(await revenue()).toBe(0);
    expect((await admin.listOrders({ refunded: true })).orders.map((o) => o.id)).toEqual([orderId]);
    expect(await history(orderId)).toEqual([["refunded", false, true], ["paid", false, true]]);
  });

  it("makes a refund of the stored total when it is too late to undo", async () => {
    const { orderId, amount } = await recorded();
    await admin.setCancelled(orderId, true); // cancelled first: can still be refunded
    const calls = stubProviders({ cancel: text(`TransId=${HYP_ID}&CCode=920`) });
    expect(await admin.refund(orderId, amount)).toMatchObject({ ok: true, how: "refunded" });
    expect(calls.cancel).toHaveLength(1);
    expect(calls.refund).toEqual([
      { action: "zikoyAPI", TransId: HYP_ID, Amount: amount.toFixed(2), Masof: FAKE.HYP_TERMINAL, PassP: FAKE.HYP_PASSP },
    ]);
    expect(await admin.getOrder(orderId)).toMatchObject({ refundHow: "refunded", refundTransactionId: "405577499" });
  });

  const TOO_LATE = `TransId=${HYP_ID}&CCode=920`;
  const boom = () => { throw new Error("socket closed http://hyp/?PassP=fake-passp"); };
  it.each([
    ["no answer to the first request", { cancel: boom }, 0],
    ["an error page", { cancel: text("<html>CCode=920</html>") }, 0],
    ["an empty answer", { cancel: text("") }, 0],
    ["two codes", { cancel: text("CCode=920&CCode=0") }, 0],
    ["a server error", { cancel: () => new Response(TOO_LATE, { status: 500 }) }, 0],
    ["an approval without its proof", { cancel: text(`TransId=${HYP_ID}&CCode=0`) }, 0],
    ["another transaction", { cancel: text("TransId=1&CCode=0&ReversalStatus=777") }, 0],
    ["a code that is not a clear refusal", { cancel: text("CCode=999") }, 0],
    ["no answer to the second request", { cancel: text(TOO_LATE), refund: boom }, 1],
    ["an unclear second answer", { cancel: text(TOO_LATE), refund: text("CCode=9") }, 1],
  ])("stays unknown, and is never tried again: %s", async (_, replies, refunds) => {
    const { orderId, amount } = await recorded();
    const calls = stubProviders(replies);
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect([calls.cancel.length, calls.refund.length]).toEqual([1, refunds]);
    expect(await admin.getOrder(orderId)).toMatchObject({ refund: "unknown", refundedAt: null, refundHow: null });
    expect((await admin.listOrders({ needsAttention: true })).orders.map((o) => o.id)).toEqual([orderId]);
    expect((await history(orderId))[0]).toEqual(["refunded", false, "unknown"]);
    expect(await revenue()).toBe(amount); // nobody knows yet
  });

  it("can be tried again after a clear refusal", async () => {
    const { orderId, amount } = await recorded();
    stubProviders({ cancel: text("CCode=901") });
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "refused", reason: "not_allowed", code: "901" });
    stubProviders({ cancel: text(TOO_LATE), refund: text("CCode=33") });
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "refused", reason: "amount_too_high", code: "33" });
    expect(await admin.getOrder(orderId)).toMatchObject({ refund: "none", refundedAt: null });
    stubProviders();
    expect(await admin.refund(orderId, amount)).toMatchObject({ ok: true });
  });

  it("asks Hyp nothing when the order does not allow it", async () => {
    const waiting = await unpaid();
    const { orderId, amount } = await recorded();
    const calls = stubProviders();
    expect(await admin.refund("nope", 1)).toEqual({ ok: false, error: "not_found" });
    expect(await admin.refund(waiting.orderId, waiting.amount)).toEqual({ ok: false, error: "not_paid" });
    expect(await admin.refund(orderId, amount - 1)).toEqual({ ok: false, error: "amount_mismatch" });
    await query("UPDATE orders SET hyp_id = 'x1&Amount=1' WHERE id = $1", [orderId]);
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "no_transaction" });
    // The server stopped halfway, long ago.
    await query("UPDATE orders SET hyp_id = $2, refund = 'pending', refund_at = now() - interval '6 minutes' WHERE id = $1", [orderId, HYP_ID]);
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect(calls).toEqual(none);
  });

  it("is said to be unknown when Hyp's answer could not be saved", async () => {
    const { orderId, amount } = await recorded();
    await query("ALTER TABLE shop_history RENAME TO away");
    stubProviders();
    try {
      expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    } finally {
      await query("ALTER TABLE away RENAME TO shop_history");
    }
    const calls = stubProviders();
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "in_progress" });
    expect(calls).toEqual(none);
  });

  it("logs what Hyp's answer looked like, and nothing it said", async () => {
    // One text, so one line in the log, which `captureLogs` quotes once more.
    const tracesOf = (line: string) => JSON.parse(JSON.parse(line.slice(line.indexOf('" "') + 2))).traces;
    const answers: [string, object][] = [
      [`TransId=${HYP_ID}&CCode=0&Hesh=EZ&ClientName=Dana`, {
        status: 200, ccode: "0", fields: ["TransId", "CCode", "Hesh", "ClientName"], transId: "same", reversalStatus: "absent",
      }],
      ["TransId=00&CCode=0&ReversalStatus=000", { ccode: "0", transId: "different", reversalStatus: "000" }],
      ["<html><b a='x'>Dana Testfield&CCode=901&PassP=fake-passp</html>", { fields: [], transId: "absent" }],
      ["CCode=dana@example.test", { ccode: "unreadable", fields: ["CCode"] }],
      ["Dana Testfield, 1 Sample Street", { ccode: "absent", fields: [], length: 31 }],
      ["CCode=901", { ccode: "901", type: "text/plain" }],
    ];
    for (const [i, [answer, expected]] of answers.entries()) {
      const { orderId, amount } = await recorded(false, `${HYP_ID}${i}`);
      logs.length = 0;
      stubProviders({ cancel: text(answer.replace(HYP_ID, `${HYP_ID}${i}`)) });
      await admin.refund(orderId, amount);
      expect(tracesOf(logs[0])).toEqual([expect.objectContaining({ action: "CancelTrans", ...expected })]);
    }
    const { orderId, amount } = await recorded(false, "777777");
    logs.length = 0;
    stubProviders({ cancel: text(TOO_LATE), refund: boom });
    await admin.refund(orderId, amount);
    expect(tracesOf(logs[0])).toEqual([
      expect.objectContaining({ action: "CancelTrans", ccode: "920", transId: "different" }),
      { action: "zikoyAPI", failure: "Error" },
    ]);
  });

  it("ends an unknown refund with what the owner saw in Hyp", async () => {
    const { orderId, amount } = await recorded();
    expect(await admin.resolveRefund(orderId, "refunded")).toEqual({ ok: false, error: "not_unknown" });
    expect(await admin.resolveRefund("nope", "refunded")).toEqual({ ok: false, error: "not_found" });
    const calls = stubProviders({ cancel: boom });
    await admin.refund(orderId, amount);

    // Two tabs at once: the first one counts.
    const both = await Promise.all([admin.resolveRefund(orderId, "cancelled"), admin.resolveRefund(orderId, "nothing")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both).toContainEqual({ ok: false, error: "not_unknown" });
    expect(calls.cancel).toHaveLength(1);
    expect(calls.refund).toHaveLength(0);

    for (const saw of ["cancelled", "refunded"] as const) {
      // The server stopped halfway: unknown after 5 minutes, not before.
      await query("UPDATE orders SET refund = 'pending', refund_how = NULL, refund_at = now() WHERE id = $1", [orderId]);
      expect(await admin.resolveRefund(orderId, saw)).toEqual({ ok: false, error: "not_unknown" });
      await query("UPDATE orders SET refund_at = now() - interval '6 minutes' WHERE id = $1", [orderId]);
      expect(await admin.resolveRefund(orderId, saw)).toEqual({ ok: true, refund: "refunded", refundedAt: expect.any(String) });
      expect(await admin.getOrder(orderId)).toMatchObject({ refund: "refunded", refundHow: saw });
      expect((await history(orderId))[0]).toEqual(["refunded", "unknown", true]);
    }
    expect(await revenue()).toBe(0);
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "already_refunded" });
    expect(calls.cancel).toHaveLength(1);
  });

  it("never asks for a second transaction once a refund was unknown", async () => {
    const { orderId, amount } = await recorded();
    const calls = stubProviders({ cancel: boom });
    await admin.refund(orderId, amount);

    // It was cancelled at Hyp, but the owner missed it: Hyp now says "too late".
    const late = stubProviders({ cancel: text(TOO_LATE) });
    for (let attempt = 1; attempt <= 2; attempt++) {
      expect(await admin.resolveRefund(orderId, "nothing")).toEqual({ ok: true, refund: "none", refundedAt: null });
      expect(await admin.getOrder(orderId)).toMatchObject({ refund: "none", refundedAt: null, refundHow: null });
      expect((await history(orderId))[0]).toEqual(["refunded", "unknown", false]);
      expect(await revenue()).toBe(amount);
      expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
      expect(late.cancel).toHaveLength(attempt);
    }
    // A clear refusal in between does not lift it.
    await admin.resolveRefund(orderId, "nothing");
    stubProviders({ cancel: text("CCode=901") });
    expect(await admin.refund(orderId, amount)).toMatchObject({ error: "refused" });
    const last = stubProviders({ cancel: text(TOO_LATE) });
    expect(await admin.refund(orderId, amount)).toEqual({ ok: false, error: "unknown" });
    expect([...calls.refund, ...late.refund, ...last.refund]).toHaveLength(0);

    // Cancelling the payment is still allowed.
    await admin.resolveRefund(orderId, "nothing");
    stubProviders();
    expect(await admin.refund(orderId, amount)).toMatchObject({ ok: true, how: "cancelled" });
  });

  it("stops the retries", async () => {
    const { orderId, amount } = await unpaid();
    stubProviders({ invoice: () => Response.json({ Success: false }) });
    await admin.recordPayment(orderId, { transactionId: HYP_ID, sendDocuments: true });
    const calls = stubProviders();
    await admin.refund(orderId, amount);
    expect(await admin.retry(orderId, { what: "invoice" })).toEqual({ ok: false, error: "not_retryable" });
    expect((await admin.listOrders({ needsAttention: true })).orders).toEqual([]);
    expect(calls.invoice).toEqual([]);
  });
});

it("both routes are for a signed-in admin on this site only", async () => {
  const { orderId, amount } = await unpaid();
  const calls = stubProviders();
  const send = async (route: typeof refundRoute, body: unknown, id = orderId, origin = "https://shop.test") => {
    const req = new NextRequest("https://shop.test/x", {
      method: "POST", headers: { origin, host: "shop.test" }, body: JSON.stringify(body),
    });
    return (await route(req, { params: Promise.resolve({ id }) })).status;
  };
  const payment = { transactionId: HYP_ID, sendDocuments: false };
  session.open = false;
  expect([await send(paymentRoute, payment), await send(refundRoute, { amount })]).toEqual([401, 401]);
  session.open = true;
  expect(await send(paymentRoute, payment, orderId, "https://evil.test")).toBe(403);
  expect(await send(refundRoute, { amount }, orderId, "https://evil.test")).toBe(403);
  for (const bad of [null, {}, { transactionId: 408941655, sendDocuments: false }, { transactionId: HYP_ID }]) {
    expect(await send(paymentRoute, bad)).toBe(400);
  }
  for (const bad of [null, {}, { amount: String(amount) }]) expect(await send(refundRoute, bad)).toBe(400);
  expect([await send(paymentRoute, payment, "nope"), await send(refundRoute, { amount }, "nope")]).toEqual([404, 404]);
  expect(await send(refundRoute, { amount })).toBe(409);
  expect(calls).toEqual(none);
  expect(await send(paymentRoute, payment)).toBe(200);
  expect(await send(paymentRoute, payment)).toBe(409);
  expect(await send(refundRoute, { amount })).toBe(200);
  expect(calls.cancel).toHaveLength(1);

  for (const bad of [null, {}, { saw: true }, { saw: "none" }]) expect(await send(outcomeRoute, bad)).toBe(400);
  expect(await send(outcomeRoute, { saw: "refunded" })).toBe(409);
  await query("UPDATE orders SET refund = 'unknown', refund_how = NULL");
  expect(await send(outcomeRoute, { saw: "refunded" }, "nope")).toBe(404);
  expect(await send(outcomeRoute, { saw: "refunded" }, orderId, "https://evil.test")).toBe(403);
  session.open = false;
  expect(await send(outcomeRoute, { saw: "refunded" })).toBe(401);
  session.open = true;
  expect(await send(outcomeRoute, { saw: "nothing" })).toBe(200);
});
