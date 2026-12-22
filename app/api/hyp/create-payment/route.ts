import { NextResponse } from "next/server";
import { createPaymentUrl } from "@/lib/hyp";
import { buildOrderDraft } from "@/lib/payment/order";
import { newOrder, signOrder } from "@/lib/payment/order-token";
import { readJson } from "@/lib/payment/read-json";

export async function POST(req: Request) {
  const result = buildOrderDraft(await readJson(req));
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const order = newOrder(result.draft);
  try {
    const orderToken = signOrder(order);
    const url = await createPaymentUrl(order);
    return NextResponse.json({
      url,
      orderId: order.id,
      amount: order.total,
      subtotal: order.subtotal,
      shippingCost: order.shipping.cost,
      currency: "ILS",
      orderToken,
    });
  } catch {
    // The cause is dropped on purpose: it can carry the Hyp URL and its keys.
    console.error("[hyp] SIGN failed", { orderId: order.id });
    return NextResponse.json({ error: "payment_unavailable" }, { status: 502 });
  }
}
