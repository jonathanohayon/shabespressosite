/**
 * The single definition of "this order is paid". Everything it trusts comes from
 * our own table and from the provider, never from the browser.
 */
import "server-only";

import type { DeliveryStatus } from "@/lib/admin/types";
import { pickupCityName } from "@/lib/catalog";
import { verifyRedirect } from "@/lib/hyp";
import { toAgorot } from "@/lib/payment/order";
import { parseRedirect } from "@/lib/payment/redirect";
import { fulfil } from "./fulfil";
import { claimPaid, findOrder, markFailed, saveOutcome, type Payment, type StoredOrder } from "./store";

export type PaymentError =
  | "invalid_request"
  | "invalid_order"
  | "payment_not_completed"
  | "payment_not_verified"
  | "verification_unavailable";

export type Paid = {
  ok: true;
  orderId: string;
  /** Its name in the buyer's language. */
  pickupCity: string | null;
  /** The `id` of its pickup point. */
  pickupCityId: string | null;
  invoice: DeliveryStatus;
  email: DeliveryStatus;
};

export type ConfirmResult = Paid | { ok: false; error: PaymentError };

/** Authorised, not charged: neither paid nor refused. */
const HELD = new Set(["700", "800"]);

/** Throws when the database is down: the buyer can reload the page later. */
export async function confirmOrder(query: unknown): Promise<ConfirmResult> {
  const redirect = parseRedirect(query);
  if (!redirect) return { ok: false, error: "invalid_request" };

  // Local checks first: Hyp is only asked about a payment that could be ours.
  const order = await findOrder(redirect.order);
  if (!order || redirect.amountAgorot !== toAgorot(order.total)) {
    return { ok: false, error: "invalid_order" };
  }
  const { id: orderId } = order;

  // VERIFY only says the redirect is authentic, so the code counts too.
  const refused = /^[1-9]\d{0,3}$/.test(redirect.ccode) && !HELD.has(redirect.ccode);
  if (redirect.ccode !== "0" && !refused) return { ok: false, error: "payment_not_completed" };

  let authentic: boolean;
  try {
    authentic = await verifyRedirect(redirect.forwarded);
  } catch {
    // The cause is dropped on purpose: a fetch error can carry the URL and its keys.
    console.error("[hyp] VERIFY unavailable", { orderId });
    return { ok: false, error: refused ? "payment_not_completed" : "verification_unavailable" };
  }
  if (refused) {
    if (authentic) await markFailed(orderId);
    return { ok: false, error: "payment_not_completed" };
  }
  if (!authentic) return { ok: false, error: "payment_not_verified" };
  return (await markPaid(order, { with: "hyp", id: redirect.id })) ?? { ok: false, error: "payment_not_verified" };
}

/**
 * For a payment its provider has just vouched for, whichever it is: one caller
 * sends the documents. null = this payment already paid another order.
 */
export async function markPaid(order: StoredOrder, payment: Payment): Promise<Paid | null> {
  const { id: orderId, shipping, customer } = order;
  const pickupCityId = shipping.method === "pickup" ? shipping.pickupCity : null;
  const pickupCity = pickupCityId === null ? null : await pickupCityName(pickupCityId, order.locale);
  const paid = { ok: true, orderId, pickupCity, pickupCityId } as const;

  const claim = await claimPaid(orderId, payment);
  if (claim === "used") {
    console.error("[order] this payment already paid another order", { orderId, with: payment.with });
    return null;
  }
  if (claim === "second") console.error("[order] paid twice, one payment is to be refunded", { orderId, with: payment.with });
  if (claim !== "claimed") {
    const { invoice, email } = (await findOrder(orderId)) ?? order;
    return { ...paid, invoice, email };
  }
  if (!customer) {
    // Paid through a link more than 30 days old. The invoice must be made by hand.
    console.error("[order] paid after its customer was deleted", { orderId });
    await Promise.all([saveOutcome(orderId, "invoice", "failed"), saveOutcome(orderId, "email", "failed")]);
    return { ...paid, invoice: "failed", email: "failed" };
  }
  return { ...paid, ...(await fulfil({ ...order, customer, paidWith: payment.with, transactionId: payment.id })) };
}
