/** What the owner does about a payment from the admin: record it, or give it back. */
import "server-only";

import type {
  RecordPaymentRequest,
  RecordPaymentResult,
  RefundRefusal,
  RefundResult,
  RefundSeen,
  ResolveRefundResult,
} from "@/lib/admin/types";
import { refundTransaction, type HypTrace, type RefundAnswer } from "@/lib/hyp";
import { refundPayPal, type PayPalRefund } from "@/lib/paypal";
import { fulfil } from "./fulfil";
import { claimPaid, claimRefund, findOrder, resolveUnknownRefund, saveRefund } from "./store";

const TRANSACTION_ID = /^[1-9]\d{3,14}$/;

/** Hyp cannot be asked about a payment, so the owner's word is taken for it. */
export async function recordPayment(
  orderId: string,
  { transactionId, sendDocuments }: RecordPaymentRequest,
): Promise<RecordPaymentResult> {
  if (!TRANSACTION_ID.test(transactionId)) return { ok: false, error: "invalid_transaction" };
  const order = await findOrder(orderId);
  if (!order) return { ok: false, error: "not_found" };
  // On an order paid by PayPal, a card payment is written down as the second one.
  if (order.status === "paid" && order.paidWith !== "paypal") return { ok: false, error: "already_paid" };
  const { customer } = order;
  if (order.status !== "paid" && sendDocuments && !customer) return { ok: false, error: "invalid_request" };

  const claim = await claimPaid(orderId, { with: "hyp", id: transactionId }, { byHand: true, silent: !sendDocuments });
  if (claim === "used") return { ok: false, error: "transaction_used" };
  if (claim === "already") return { ok: false, error: "already_paid" };
  if (claim === "second") {
    const { invoice, email } = (await findOrder(orderId)) ?? order;
    return { ok: true, invoice, email, paidTwice: true };
  }
  if (!sendDocuments || !customer) return { ok: true, invoice: "skipped", email: "skipped" };
  return { ok: true, ...(await fulfil({ ...order, customer, paidWith: "hyp", transactionId })) };
}

const reasonOf = (code: string): RefundRefusal =>
  code === "33" ? "amount_too_high" : /^(12|16|17|3\d\d|901|902)$/.test(code) ? "not_allowed" : "other";

/** PayPal is asked again before it refunds, so a second click cannot refund twice. */
async function refundAtPayPal(orderId: string, captureId: string): Promise<RefundResult> {
  const answer: PayPalRefund = await refundPayPal(captureId);
  try {
    if (answer.result === "refunded") {
      const at = await saveRefund(orderId, { refund: "refunded", how: "refunded", hypId: answer.id });
      return { ok: true, refundedAt: at.toISOString(), how: "refunded" };
    }
    await saveRefund(orderId, { refund: answer.result === "refused" ? "none" : "unknown" });
  } catch {
    // It stays pending in the table: the hourly check asks PayPal.
    console.error("[order] refund not saved, look in PayPal", { orderId, result: answer.result });
    return { ok: false, error: "unknown" };
  }
  if (answer.result === "unknown") return { ok: false, error: "unknown" };
  return { ok: false, error: "refused", reason: "other", code: answer.code };
}

/** Asks Hyp once. Whatever is not a clear answer stays "unknown", until `resolveRefund`. */
export async function refund(orderId: string, amount: number): Promise<RefundResult> {
  const claim = await claimRefund(orderId, amount);
  if (!claim.ok) return claim;
  if (claim.paidWith === "paypal") return refundAtPayPal(orderId, claim.transactionId);

  let answer: RefundAnswer & { traces: HypTrace[] };
  try {
    answer = await refundTransaction(claim.transactionId, claim.total, claim);
  } catch {
    // Thrown only before anything was sent, when Hyp's keys are missing.
    answer = { result: "refused", code: "", traces: [] };
  }
  try {
    // As JSON, to stay on one line: Railway shows each line as a separate entry.
    switch (answer.result) {
      case "refused":
        console.error("[hyp] refund refused", JSON.stringify({ orderId, code: answer.code, traces: answer.traces }));
        await saveRefund(orderId, { refund: "none" });
        return { ok: false, error: "refused", reason: reasonOf(answer.code), code: answer.code };
      case "unknown":
        console.error("[hyp] refund unknown, check in Hyp", JSON.stringify({ orderId, traces: answer.traces }));
        await saveRefund(orderId, { refund: "unknown" });
        return { ok: false, error: "unknown" };
      default: {
        const how = answer.result;
        const hypId = answer.result === "refunded" ? answer.id : null;
        const at = await saveRefund(orderId, { refund: "refunded", how, hypId });
        return { ok: true, refundedAt: at.toISOString(), how };
      }
    }
  } catch {
    // It stays pending in the table, which reads as unknown after 5 minutes.
    console.error("[order] refund not saved, check in Hyp", { orderId, result: answer.result });
    return { ok: false, error: "unknown" };
  }
}

/** Writes down what the owner saw in Hyp after an unknown refund. Asks Hyp nothing. */
export async function resolveRefund(orderId: string, saw: RefundSeen): Promise<ResolveRefundResult> {
  const result = await resolveUnknownRefund(orderId, saw);
  if (!result.ok) return result;
  return { ok: true, refund: saw === "nothing" ? "none" : "refunded", refundedAt: result.refundedAt?.toISOString() ?? null };
}
