import { NextResponse } from "next/server";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { getCheckoutCatalog } from "@/lib/catalog";
import { createPaymentUrl } from "@/lib/hyp";
import { createOrder, newOrderId } from "@/lib/orders/store";
import type { CreatePaymentError, CreatePaymentReply } from "@/lib/payment/checkout-contract";
import { parseConsent } from "@/lib/payment/consent";
import { buildOrderDraft } from "@/lib/payment/order";
import { readJson } from "@/lib/payment/read-json";

const refuse = (body: CreatePaymentError, status: number) => NextResponse.json(body, { status });

const ATTEMPT_ID = /^[\w-]{8,64}$/;

export async function POST(req: Request) {
  if (!ONLINE_PAYMENT_OPEN) return refuse({ error: "checkout_closed" }, 503);

  const body = await readJson(req);
  let catalog;
  try {
    catalog = await getCheckoutCatalog();
  } catch (error) {
    // Without today's prices nothing is sold, rather than sold at an old price.
    console.error("[catalog] prices unavailable, no payment link given", {
      code: (error as { code?: string }).code,
    });
    return refuse({ error: "payment_unavailable" }, 502);
  }
  const result = buildOrderDraft(body, catalog);
  if (!result.ok) {
    const { problem } = result;
    const conflict = problem.error === "price_changed" || problem.error === "unavailable";
    return refuse(problem, conflict ? 409 : 400);
  }

  const { attemptId, marketingConsent } = body as {
    attemptId?: unknown;
    marketingConsent?: unknown;
  };
  const order = { ...result.draft, id: newOrderId() };

  let url: string;
  try {
    url = await createPaymentUrl(order);
  } catch {
    // The cause is dropped on purpose: it can carry the Hyp URL and its keys.
    console.error("[hyp] SIGN failed", { orderId: order.id });
    return refuse({ error: "payment_unavailable" }, 502);
  }
  try {
    // Before the link is handed out: nobody can pay an order we did not record.
    await createOrder(
      order,
      typeof attemptId === "string" && ATTEMPT_ID.test(attemptId) ? attemptId : null,
      parseConsent(marketingConsent),
    );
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
    shippingCost: order.shipping.cost,
    currency: "ILS",
  } satisfies CreatePaymentReply);
}
