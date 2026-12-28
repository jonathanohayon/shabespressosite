/** A PayPal payment, from the buyer's click to a paid order. */
import "server-only";

import { isDeepStrictEqual } from "node:util";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { Consent } from "@/lib/payment/consent";
import { toAgorot, type OrderDraft } from "@/lib/payment/order";
import {
  capturePayPalOrder,
  captureStatus,
  createPayPalOrder,
  getPayPalOrder,
  type PayPalOrder,
} from "@/lib/paypal";
import { markPaid, type Paid } from "./confirm";
import {
  beginCapture,
  endCapture,
  endOldCaptures,
  findByPayPal,
  findOrder,
  notePayPalRefund,
  openPayPalOrders,
  orderForAttempt,
  savePayPalId,
  unclearCaptures,
  unclearPayPalRefunds,
  type StoredOrder,
  type UnclearCapture,
} from "./store";

export type CaptureResult =
  | Paid
  /** Certain: PayPal took no money. */
  | { ok: false; error: "declined" | "not_completed" }
  /** Paid another way; PayPal took no money. */
  | { ok: false; error: "already_paid"; orderId: string }
  /** Money may have moved. */
  | { ok: false; error: "unknown" };

/** The machines are the same, so the prices and the discount decide. A newer rate giving the same ones changes nothing. */
const samePrices = (a: ForeignAmounts | null, b: ForeignAmounts | null) =>
  isDeepStrictEqual(
    [a?.currency, a?.unitPrices, a?.shippingCost, a?.discount ?? 0],
    [b?.currency, b?.unitPrices, b?.shippingCost, b?.discount ?? 0],
  );

/** Throws when PayPal or the database gives no clear answer: then there is nothing to pay. */
export async function openPayPal(
  draft: OrderDraft,
  attemptId: string | null,
  consent: Consent,
): Promise<{ paidOrderId: string } | { orderId: string; paypalOrderId: string }> {
  const found = await orderForAttempt(draft, attemptId, consent);
  if ("paidOrderId" in found) return found;
  const { orderId, paypalOrderId: known } = found;
  const foreign = draft.foreign ?? null;

  if (known) {
    const before = await getPayPalOrder(known);
    if (before?.captures.length) {
      const order = await findOrder(orderId);
      const settled = order && (await settle(order, before));
      if (settled?.ok) return { paidOrderId: orderId };
      if (settled?.error !== "declined") throw new Error("a PayPal payment of this order is not settled");
    }
    if (before && before.status !== "VOIDED" && before.status !== "COMPLETED" && samePrices(found.foreign, foreign)) {
      return { orderId, paypalOrderId: known };
    }
    await endOldCaptures(known);
  }
  const created = await createPayPalOrder({ ...draft, id: orderId });
  // Of two requests at once, both get the one that was saved.
  const saved = await savePayPalId(orderId, known, created, foreign);
  if (!samePrices(saved.foreign, foreign)) throw new Error("another request opened this order at another price");
  return { orderId, paypalOrderId: saved.paypalOrderId };
}

/** Marks our order paid if PayPal's own record says so, and only then. */
async function settle(order: StoredOrder, paypal: PayPalOrder): Promise<CaptureResult> {
  const orderId = order.id;
  const capture = paypal.captures.at(-1);
  if (!capture) return { ok: false, error: "not_completed" };
  if (capture.status === "DECLINED" || capture.status === "FAILED") return { ok: false, error: "declined" };
  if (capture.status !== "COMPLETED") {
    console.error("[paypal] payment not completed, look in PayPal", { orderId, status: capture.status, reason: capture.reason });
    return { ok: false, error: "unknown" };
  }
  // What PayPal was asked for, even if a card has paid the order since.
  const [currency, total] = order.foreign ? [order.foreign.currency, order.foreign.total] : ["ILS", order.total];
  const right =
    paypal.customId === orderId && capture.currency === currency && toAgorot(Number(capture.amount)) === toAgorot(total);
  if (!right || !capture.id) {
    console.error("[paypal] payment does not match its order, look in PayPal", { orderId, captureId: capture.id });
    return { ok: false, error: "unknown" };
  }
  const paid = await markPaid(order, { with: "paypal", id: capture.id, foreign: order.foreign });
  return paid ?? { ok: false, error: "unknown" };
}

/** Safe to repeat: PayPal captures an order once, and one caller sends the documents. */
export async function capturePayPal(paypalOrderId: string): Promise<CaptureResult> {
  const order = await findByPayPal(paypalOrderId);
  // Not ours, or replaced by a newer one: only this function takes money, and it never did.
  if (!order) return { ok: false, error: "not_completed" };

  if (order.status === "paid") {
    if (order.paidWith === "paypal" && order.transactionId) {
      // A reloaded confirmation page: PayPal has nothing to add.
      return (await markPaid(order, { with: "paypal", id: order.transactionId })) ?? { ok: false, error: "unknown" };
    }
    return paidElsewhere(order, paypalOrderId, order.id);
  }

  let begun = await beginCapture(order.id, paypalOrderId);
  if (begun.state === "busy") {
    // The buyer waits for an answer, so PayPal is asked now rather than in an hour.
    for (const capture of begun.unclear) await settleUnclear(capture);
    begun = await beginCapture(order.id, paypalOrderId);
  }
  if (begun.state === "paid") {
    if (begun.orderId === order.id) return capturePayPal(paypalOrderId);
    return paidElsewhere(order, paypalOrderId, begun.orderId);
  }
  if (begun.state === "replaced") return { ok: false, error: "not_completed" };
  if (begun.state === "busy") {
    console.error("[paypal] nothing taken, another payment of this buyer is unclear", { orderId: order.id, others: begun.unclear.map((capture) => capture.orderId) });
    return { ok: false, error: "unknown" };
  }
  const result = await takeMoney(order, paypalOrderId);
  // Unclear, or stopped by an error: it stays, and no other order of the attempt is charged.
  if (result.ok || result.error !== "unknown") await endCapture(begun.captureId);
  return result;
}

/** `paidOrderId` is paid. Nothing is taken for `order`, but PayPal may have its money already. */
async function paidElsewhere(order: StoredOrder, paypalOrderId: string, paidOrderId: string): Promise<CaptureResult> {
  const before = await getPayPalOrder(paypalOrderId);
  if (!before?.captures.length) return { ok: false, error: "already_paid", orderId: paidOrderId };
  return settle(order, before);
}

/** Looks up a capture that never got a clear answer, and lets it go if PayPal took nothing. */
async function settleUnclear({ orderId, paypalOrderId }: UnclearCapture): Promise<void> {
  const order = await findOrder(orderId);
  if (!order) return;
  const paypal = await getPayPalOrder(paypalOrderId);
  const result = paypal?.captures.length ? await settle(order, paypal) : null;
  if (!result || (!result.ok && result.error === "declined")) await endOldCaptures(paypalOrderId);
}

async function takeMoney(order: StoredOrder, paypalOrderId: string): Promise<CaptureResult> {
  let refusal: string | null = null;
  let answered = true;
  try {
    const answer = await capturePayPalOrder(paypalOrderId);
    if (!answer.accepted) refusal = answer.issue;
  } catch {
    answered = false;
  }
  const after = await getPayPalOrder(paypalOrderId);
  if (after?.captures.length) return settle(order, after);
  if (!answered || refusal === null || refusal === "ORDER_ALREADY_CAPTURED" || refusal === "DUPLICATE_INVOICE_ID") {
    console.error("[paypal] capture unclear, look in PayPal", { orderId: order.id });
    return { ok: false, error: "unknown" };
  }
  return { ok: false, error: refusal === "INSTRUMENT_DECLINED" ? "declined" : "not_completed" };
}

/** Looks a payment up without taking any money. False when it is not one of ours. */
export async function checkPayPal(paypalOrderId: string): Promise<boolean> {
  const order = await findByPayPal(paypalOrderId);
  if (!order) return false;
  const paypal = await getPayPalOrder(paypalOrderId);
  if (paypal?.captures.length) await settle(order, paypal);
  return true;
}

/** Writes a refund down once PayPal confirms it. "partial": only the owner knows what it was for. */
export async function checkPayPalRefund(captureId: string): Promise<"noted" | "partial" | "none" | "not_ours"> {
  const status = await captureStatus(captureId);
  if (status === "PARTIALLY_REFUNDED") return "partial";
  if (status !== "REFUNDED") return "none";
  return (await notePayPalRefund(captureId)) ? "noted" : "not_ours";
}

/** For notifications that never came. An order PayPal cannot read does not stop the others. */
export async function checkOpenPayPal(): Promise<void> {
  let failed = 0;
  const each = async <T>(ids: T[], check: (id: T) => Promise<unknown>) => {
    for (const id of ids) await check(id).catch(() => (failed += 1));
  };
  await each(await openPayPalOrders(), checkPayPal);
  await each(await unclearCaptures(), settleUnclear);
  await each(await unclearPayPalRefunds(), checkPayPalRefund);
  if (failed) console.error("[paypal] payments not checked, next try in an hour", { count: failed });
}
