/** Sends the order e-mail through Resend, to the customer or to the shop. */

import { Resend } from "resend";
import { EMAIL_FROM } from "@/config/brand";
import type { SendOutcome } from "@/lib/orders/types";
import type { Order } from "@/lib/payment/order";
import { renderOrderEmail } from "./render";

const TIMEOUT_MS = 10_000;

/** "failed" only when Resend refuses the e-mail; "unknown" when it did not say. */
export async function sendOrderEmail(
  order: Order,
  to: string,
  audience: "customer" | "shop",
): Promise<SendOutcome> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[email] RESEND_API_KEY missing");
    return "failed";
  }

  const { subject, html } = renderOrderEmail({ ...order, orderId: order.id });
  // The SDK takes no abort signal, so the wait is bounded here.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SendOutcome>((resolve) => {
    timer = setTimeout(() => resolve("unknown"), TIMEOUT_MS);
  });
  const sending = new Resend(apiKey).emails
    .send(
      { from: EMAIL_FROM, to, subject, html },
      { idempotencyKey: `order/${audience}/${order.id}` },
    )
    .then(({ error }): SendOutcome => {
      if (!error) return "sent";
      // 409 = the same e-mail is being sent by another request.
      const { statusCode: code } = error;
      return code && code >= 400 && code < 500 && code !== 409 ? "failed" : "unknown";
    });
  try {
    return await Promise.race([sending, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
