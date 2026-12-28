import { NextResponse } from "next/server";
import { openPayPal } from "@/lib/orders/paypal";
import { readCheckout, refuse } from "@/lib/payment/checkout";
import type { CreatePayPalReply } from "@/lib/payment/checkout-contract";
import { paypalClientId } from "@/lib/paypal";

/** Nothing is charged here: the buyer still has to approve, then `capture` runs. */
export async function POST(req: Request) {
  const checkout = await readCheckout(req, { foreign: true });
  if ("refusal" in checkout) return checkout.refusal;
  if (!paypalClientId()) return refuse({ error: "payment_unavailable" }, 502);

  const { draft, attemptId, consent } = checkout;
  try {
    const opened = await openPayPal(draft, attemptId, consent);
    if ("paidOrderId" in opened) return refuse({ error: "already_paid", orderId: opened.paidOrderId }, 409);
    const { total, subtotal, shippingCost, discount = 0 } =
      draft.foreign ?? { ...draft, shippingCost: draft.shipping.cost, discount: draft.coupon?.discount };
    return NextResponse.json({
      ...opened,
      amount: total,
      subtotal,
      discount,
      shippingCost,
      currency: draft.foreign?.currency ?? "ILS",
    } satisfies CreatePayPalReply);
  } catch (error) {
    // The code only: a message can quote the customer's details.
    console.error("[paypal] order not opened", { code: (error as { code?: string }).code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
}
