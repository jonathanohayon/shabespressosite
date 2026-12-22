import { NextResponse } from "next/server";
import { confirmOrder, type PaymentError } from "@/lib/orders/confirm";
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
  try {
    const result = await confirmOrder((body as { query?: unknown }).query);
    return result.ok ? NextResponse.json(result) : refuse(result.error);
  } catch (error) {
    // The code only: a database message can quote the customer's details.
    console.error("[order] confirmation failed", { code: (error as { code?: string }).code });
    return refuse("verification_unavailable");
  }
}
