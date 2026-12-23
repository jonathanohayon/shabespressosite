import { NextResponse } from "next/server";
import { capturePayPal, type CaptureResult } from "@/lib/orders/paypal";
import { isPayPalId } from "@/lib/paypal";
import { readJson } from "@/lib/payment/read-json";

const STATUS = { declined: 402, not_completed: 402, already_paid: 409, unknown: 502 } as const;

/** Takes the money of an approved PayPal order. Safe to repeat. */
export async function POST(req: Request) {
  const body = (await readJson(req, 1_000)) as { paypalOrderId?: unknown } | null | undefined;
  let result: CaptureResult;
  if (!isPayPalId(body?.paypalOrderId)) {
    result = { ok: false, error: "not_completed" };
  } else {
    try {
      result = await capturePayPal(body.paypalOrderId);
    } catch (error) {
      // The code only: a database message can quote the customer's details.
      console.error("[paypal] capture failed, look in PayPal", {
        paypalOrderId: body.paypalOrderId,
        code: (error as { code?: string }).code,
      });
      result = { ok: false, error: "unknown" };
    }
  }
  return NextResponse.json(result, { status: result.ok ? 200 : STATUS[result.error] });
}
