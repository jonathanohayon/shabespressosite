/**
 * The single definition of "this order is paid". Everything that acts on a paid
 * order must go through here.
 */

import { verifyRedirect } from "@/lib/hyp";
import { toAgorot, type Order } from "./order";
import { readOrderToken } from "./order-token";
import { parseRedirect } from "./redirect";

export type PaymentError =
  | "invalid_request"
  | "invalid_order"
  | "payment_not_completed"
  | "payment_not_verified"
  | "verification_unavailable";

export type PaidOrderResult =
  | { ok: true; order: Order }
  | { ok: false; error: PaymentError };

export async function getPaidOrder(
  orderToken: unknown,
  query: unknown,
): Promise<PaidOrderResult> {
  // Local checks first: Hyp is only asked about a payment that could be ours.
  const order = readOrderToken(orderToken);
  if (!order) return { ok: false, error: "invalid_order" };

  const redirect = parseRedirect(query);
  if (!redirect) return { ok: false, error: "invalid_request" };

  if (redirect.order !== order.id || redirect.amountAgorot !== toAgorot(order.total)) {
    return { ok: false, error: "invalid_order" };
  }
  // VERIFY only says the redirect is authentic. 700 and 800 are authentic too,
  // but authorised without being charged.
  if (redirect.ccode !== "0") return { ok: false, error: "payment_not_completed" };

  let authentic: boolean;
  try {
    authentic = await verifyRedirect(redirect.forwarded);
  } catch {
    // The cause is dropped on purpose: a fetch error can carry the URL and its keys.
    console.error("[hyp] VERIFY unavailable", { orderId: order.id });
    return { ok: false, error: "verification_unavailable" };
  }
  return authentic ? { ok: true, order } : { ok: false, error: "payment_not_verified" };
}
