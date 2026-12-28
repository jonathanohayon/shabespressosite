import { NextResponse } from "next/server";
import { freeOrderByConfirmation } from "@/lib/orders/free";
import { readJson } from "@/lib/payment/read-json";

/** What became of a free order, for its buyer's success page. Changes nothing. */
export async function POST(req: Request) {
  const { confirmation } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  try {
    const order = await freeOrderByConfirmation(confirmation);
    return order ? NextResponse.json(order) : NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  } catch (error) {
    console.error("[order] free order not read", { code: (error as { code?: string }).code });
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 502 });
  }
}
