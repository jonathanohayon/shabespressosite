/** What the shop sends for a paid order: tax invoice, e-mail, copy to the shop. */
import "server-only";

import { getOrderCopyEmail, pickupCityName } from "@/lib/catalog";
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

/** The buyer reads the city's name, not the id the order stores. */
async function forReading(order: Order): Promise<Order> {
  const { shipping, locale } = order;
  if (shipping.method !== "pickup") return order;
  const pickupCity = await pickupCityName(shipping.pickupCity, locale);
  return { ...order, shipping: { ...shipping, pickupCity } };
}

/** Call it only after claiming the order, or its retry, in the store. */
export async function send(order: Order, what: "invoice" | "email"): Promise<SendOutcome> {
  const outcome = await attempt(what, order.id, async () =>
    what === "invoice"
      ? sendInvoice(order)
      : sendOrderEmail(await forReading(order), order.customer.email, "customer"),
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
    if (to) return sendOrderEmail(await forReading(order), to, "shop");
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
