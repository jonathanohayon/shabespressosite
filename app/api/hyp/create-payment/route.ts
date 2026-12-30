import { NextResponse } from "next/server";
import { createPaymentUrl } from "@/lib/hyp";
import { hypIssuesInvoices } from "@/lib/invoice";
import { createOrder, newOrderId, paidOrderOf } from "@/lib/orders/store";
import { readCheckout, refuse } from "@/lib/payment/checkout";
import type { CreatePaymentReply } from "@/lib/payment/checkout-contract";

export async function POST(req: Request) {
  const checkout = await readCheckout(req);
  if ("refusal" in checkout) return checkout.refusal;

  let id: string;
  let url: string;
  try {
    const paid = await paidOrderOf(checkout.attemptId);
    if (paid) return refuse({ error: "already_paid", orderId: paid }, 409);
    id = await newOrderId();
  } catch (error) {
    console.error("[order] not checked, no payment link given", { code: (error as { code?: string }).code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
  const order = { ...checkout.draft, id, invoiceBy: hypIssuesInvoices() ? ("hyp" as const) : null };
  try {
    url = await createPaymentUrl(order);
  } catch {
    // The cause is dropped on purpose: it can carry the Hyp URL and its keys.
    console.error("[hyp] SIGN failed", { orderId: order.id });
    return refuse({ error: "payment_unavailable" }, 502);
  }
  try {
    // Before the link is handed out: nobody can pay an order we did not record.
    await createOrder(order, checkout.attemptId, checkout.consent);
  } catch (error) {
    // The code only: a database message can quote the customer's details.
    const { code } = error as { code?: string };
    console.error("[order] not recorded, no payment link given", { orderId: order.id, code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
  return NextResponse.json({
    url,
    orderId: order.id,
    amount: order.total,
    subtotal: order.subtotal,
    discount: order.coupon?.discount ?? 0,
    shippingCost: order.shipping.cost,
    currency: "ILS",
  } satisfies CreatePaymentReply);
}
