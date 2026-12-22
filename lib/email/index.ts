/** Sends the order e-mail through Resend, to the customer or to the shop. */

import { Resend } from "resend";
import { EMAIL_FROM } from "@/config/brand";
import type { Order } from "@/lib/payment/order";
import { renderOrderEmail } from "./render";

const TIMEOUT_MS = 10_000;

/** True only when Resend accepts the e-mail in time. */
export async function sendOrderEmail(
  order: Order,
  to: string,
  audience: "customer" | "shop",
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[email] RESEND_API_KEY missing");
    return false;
  }

  const { subject, html } = renderOrderEmail({ ...order, orderId: order.id });
  // The SDK takes no abort signal, so the wait is bounded here.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), TIMEOUT_MS);
  });
  const sending = new Resend(apiKey).emails
    .send(
      { from: EMAIL_FROM, to, subject, html },
      { idempotencyKey: `order/${audience}/${order.id}` },
    )
    .then(({ error }) => !error);
  try {
    return await Promise.race([sending, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
