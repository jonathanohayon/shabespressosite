/**
 * What the shop does once, after an order is proven paid: tax invoice, customer
 * e-mail, copy to the shop. Call it only with an order from `getPaidOrder`.
 */

import { sendOrderEmail } from "@/lib/email";
import { sendInvoice } from "@/lib/yeshinvoice";
import type { Order } from "./order";
import { ORDER_TOKEN_TTL_MS } from "./order-token";

export type SendStatus = "sent" | "failed" | "already";
export type Fulfilment = { invoice: SendStatus; email: SendStatus };

/**
 * Order id → time after which its token is dead and the entry can go.
 *
 * Honest limit: this lives in the memory of one server process. A restart, a
 * redeploy or a second replica (or serverless instance) forgets it, and the same
 * paid order could then be invoiced again. Only the orders table can fix that.
 */
const claimed = new Map<string, number>();

function claim(order: Order, now = Date.now()): boolean {
  for (const [id, until] of claimed) if (until <= now) claimed.delete(id);
  if (claimed.has(order.id)) return false;
  claimed.set(order.id, order.issuedAt + ORDER_TOKEN_TTL_MS);
  return true;
}

/** Logs carry the order id and nothing about the customer or the provider reply. */
async function attempt(
  what: string,
  order: Order,
  send: () => Promise<boolean>,
): Promise<"sent" | "failed"> {
  try {
    if (await send()) return "sent";
  } catch {
    // Reported below; the error itself may hold provider or customer data.
  }
  console.error(`[order] ${what} failed or unknown, handle by hand`, {
    orderId: order.id,
  });
  return "failed";
}

async function copyToShop(order: Order): Promise<void> {
  const to = process.env.ORDER_COPY_EMAIL?.trim();
  if (!to) {
    console.error("[order] ORDER_COPY_EMAIL is not set, shop copy skipped", {
      orderId: order.id,
    });
    return;
  }
  await attempt("shop copy", order, () => sendOrderEmail(order, to, "shop"));
}

export async function fulfilOnce(order: Order): Promise<Fulfilment> {
  // Claimed before sending and never released: after a timeout the invoice may
  // exist, and a second attempt could issue a second tax invoice.
  if (!claim(order)) return { invoice: "already", email: "already" };

  const [invoice, email] = await Promise.all([
    attempt("invoice", order, () => sendInvoice(order)),
    attempt("customer e-mail", order, () =>
      sendOrderEmail(order, order.customer.email, "customer"),
    ),
    copyToShop(order),
  ]);
  return { invoice, email };
}
