import { NextResponse } from "next/server";
import { fulfilOnce } from "@/lib/payment/fulfil";
import { getPaidOrder, type PaymentError } from "@/lib/payment/paid-order";
import { readJson } from "@/lib/payment/read-json";

const STATUS: Record<PaymentError, number> = {
  invalid_request: 400,
  invalid_order: 400,
  payment_not_completed: 402,
  payment_not_verified: 402,
  verification_unavailable: 502,
};

function refuse(error: PaymentError) {
  return NextResponse.json({ ok: false, error }, { status: STATUS[error] });
}

/** The only path that confirms an order, issues its invoice and sends its e-mails. */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (typeof body !== "object" || body === null) return refuse("invalid_request");
  const { orderToken, query } = body as { orderToken?: unknown; query?: unknown };

  try {
    const result = await getPaidOrder(orderToken, query);
    if (!result.ok) return refuse(result.error);
    const sent = await fulfilOnce(result.order);
    return NextResponse.json({ ok: true, orderId: result.order.id, ...sent });
  } catch {
    console.error("[hyp] verify crashed (is HYP_KEY set?)");
    return refuse("verification_unavailable");
  }
}
