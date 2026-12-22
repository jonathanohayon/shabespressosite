/** What the shop sends for a paid order: tax invoice, e-mail, copy to the shop. */
import "server-only";

import { getOrderCopyEmail, getPickupPoint } from "@/lib/catalog";
import { sendOrderEmail } from "@/lib/email";
import type { Order } from "@/lib/payment/order";
import { sendInvoice } from "@/lib/yeshinvoice";
import { saveOutcome } from "./store";
import type { SendOutcome } from "./types";

/** Logs carry the order id and nothing about the customer or the provider reply. */
async function attempt(
  what: string,
  orderId: string,
  send: () => Promise<SendOutcome>,
): Promise<SendOutcome> {
  let outcome: SendOutcome = "unknown";
  try {
    outcome = await send();
  } catch {
    // Reported below; the error itself may hold provider or customer data.
  }
  if (outcome !== "sent") console.error(`[order] ${what} ${outcome}`, { orderId });
  return outcome;
}

/** The e-mail says where to go; the order stores only the city's id. */
async function sendEmailFor(order: Order, to: string, audience: "customer" | "shop") {
  const { shipping } = order;
  const point = shipping.method === "pickup" ? await getPickupPoint(shipping.pickupCity) : null;
  return sendOrderEmail(order, to, audience, point);
}

/** Call it only after claiming the order, or its retry, in the store. */
export async function send(order: Order, what: "invoice" | "email"): Promise<SendOutcome> {
  const outcome = await attempt(what, order.id, async () =>
    what === "invoice"
      ? sendInvoice(order)
      : sendEmailFor(order, order.customer.email, "customer"),
  );
  try {
    await saveOutcome(order.id, what, outcome);
  } catch {
    // It stays pending in the table, which reads as unknown after 5 minutes.
    console.error(`[order] ${what} ${outcome}, not saved`, { orderId: order.id });
  }
  return outcome;
}

async function copyToShop(order: Order): Promise<void> {
  await attempt("shop copy", order.id, async () => {
    const to = await getOrderCopyEmail();
    if (to) return sendEmailFor(order, to, "shop");
    console.error("[order] no address for the shop copy", { orderId: order.id });
    return "sent"; // nothing to send
  });
}

export async function fulfil(order: Order) {
  const [invoice, email] = await Promise.all([
    send(order, "invoice"),
    send(order, "email"),
    copyToShop(order),
  ]);
  return { invoice, email };
}
