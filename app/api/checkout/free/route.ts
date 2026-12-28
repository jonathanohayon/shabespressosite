import { NextResponse } from "next/server";
import { freeOrderById, placeFreeOrder } from "@/lib/orders/free";
import { readCheckout, refuse, refuseCoupon } from "@/lib/payment/checkout";

/** Places an order that a coupon has brought to 0. Asking again for the same attempt gives the same order. */
export async function POST(req: Request) {
  const checkout = await readCheckout(req, { foreign: true, free: true });
  try {
    if ("refusal" in checkout) {
      const before = checkout.paidOrderId && (await freeOrderById(checkout.paidOrderId));
      return before ? NextResponse.json(before) : checkout.refusal;
    }
    const result = await placeFreeOrder(checkout.draft, checkout.attemptId, checkout.consent);
    if ("refused" in result) return refuseCoupon(result.refused);
    if ("placed" in result) return NextResponse.json(result.placed);
    const before = await freeOrderById(result.paidOrderId);
    return before ? NextResponse.json(before) : refuse({ error: "already_paid", orderId: result.paidOrderId }, 409);
  } catch (error) {
    // The code only: a message can quote the customer's details.
    console.error("[order] free order not placed", { code: (error as { code?: string }).code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
}
