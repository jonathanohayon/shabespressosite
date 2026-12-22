/** What the owner does about a payment from the admin: record it, or give it back. */
import "server-only";

import type {
  RecordPaymentRequest,
  RecordPaymentResult,
  RefundRefusal,
  RefundResult,
} from "@/lib/admin/types";
import { refundTransaction, type RefundAnswer } from "@/lib/hyp";
import { fulfil } from "./fulfil";
import { claimRecorded, claimRefund, findOrder, saveRefund } from "./store";

const TRANSACTION_ID = /^[1-9]\d{3,14}$/;

/** Hyp cannot be asked about a payment, so the owner's word is taken for it. */
export async function recordPayment(
  orderId: string,
  { transactionId, sendDocuments }: RecordPaymentRequest,
): Promise<RecordPaymentResult> {
  if (!TRANSACTION_ID.test(transactionId)) return { ok: false, error: "invalid_transaction" };
  const order = await findOrder(orderId);
  if (!order) return { ok: false, error: "not_found" };
  if (order.status === "paid") return { ok: false, error: "already_paid" };
  const { customer } = order;
  if (sendDocuments && !customer) return { ok: false, error: "invalid_request" };

  const claim = await claimRecorded(orderId, transactionId, !sendDocuments);
  if (claim === "used") return { ok: false, error: "transaction_used" };
  if (claim === "already") return { ok: false, error: "already_paid" };
  if (!sendDocuments || !customer) return { ok: true, invoice: "skipped", email: "skipped" };
  return { ok: true, ...(await fulfil({ ...order, customer })) };
}

const reasonOf = (code: string): RefundRefusal =>
  code === "33" ? "amount_too_high" : /^(12|16|17|3\d\d|901|902)$/.test(code) ? "not_allowed" : "other";

/** Asks Hyp once. Whatever is not a clear answer stays "unknown" on the order, for good. */
export async function refund(orderId: string, amount: number): Promise<RefundResult> {
  const claim = await claimRefund(orderId, amount);
  if (!claim.ok) return claim;

  let answer: RefundAnswer = { result: "unknown" };
  try {
    answer = await refundTransaction(claim.transactionId, claim.total);
  } catch {
    // Thrown only before anything was sent, when Hyp's keys are missing.
    answer = { result: "refused", code: "" };
  }
  try {
    switch (answer.result) {
      case "refused":
        console.error("[hyp] refund refused", { orderId, code: answer.code });
        await saveRefund(orderId, { refund: "none" });
        return { ok: false, error: "refused", reason: reasonOf(answer.code), code: answer.code };
      case "unknown":
        console.error("[hyp] refund unknown, check in Hyp", { orderId });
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
