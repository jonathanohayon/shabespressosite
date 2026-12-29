/** What the shop sends for a paid order: tax invoice, e-mail, copy to the shop. */
import "server-only";

import { FREE_ORDERS_GET_INVOICE } from "@/config/payment";
import { getOrderCopyEmail, getPickupPoint } from "@/lib/catalog";
import { sendNoticeEmail, sendOrderEmail } from "@/lib/email";
import { issueInvoice, type InvoiceDocument } from "@/lib/invoice";
import type { Order } from "@/lib/payment/order";
import { saveOutcome, type Sent } from "./store";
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
async function pickupPointOf({ shipping }: Order) {
  return shipping.method === "pickup" ? getPickupPoint(shipping.pickupCity) : null;
}

/** A buyer who replies writes to the shop. */
async function writeToCustomer(order: Order, what: "email" | "notice") {
  // The e-mail matters more than the address for replies.
  const replyTo = await getOrderCopyEmail().catch(() => null);
  if (what === "notice") return sendNoticeEmail(order, await pickupPointOf(order), replyTo);
  return sendOrderEmail(order, order.customer.email, "customer", await pickupPointOf(order), replyTo);
}

/** Call it only after claiming the order, or its retry, in the store. */
export async function send(order: Order, what: Sent): Promise<SendOutcome> {
  let document: InvoiceDocument | null = null;
  const outcome = await attempt(what, order.id, async () => {
    if (what !== "invoice") return writeToCustomer(order, what);
    const issued = await issueInvoice(order);
    document = issued.document;
    return issued.outcome;
  });
  try {
    await saveOutcome(order.id, what, outcome, document);
  } catch {
    // It stays pending in the table, which reads as unknown after 5 minutes.
    console.error(`[order] ${what} ${outcome}, not saved`, { orderId: order.id });
  }
  return outcome;
}

async function copyToShop(order: Order): Promise<void> {
  await attempt("shop copy", order.id, async () => {
    const to = await getOrderCopyEmail();
    // The shop replies to its copy to write to the buyer.
    if (to) return sendOrderEmail(order, to, "shop", await pickupPointOf(order), order.customer.email);
    console.error("[order] no address for the shop copy", { orderId: order.id });
    return "sent"; // nothing to send
  });
}

export async function fulfil(order: Order) {
  const [invoice, email] = await Promise.all([
    order.paidWith === "free" && !FREE_ORDERS_GET_INVOICE ? ("skipped" as const) : send(order, "invoice"),
    send(order, "email"),
    copyToShop(order),
  ]);
  return { invoice, email };
}
