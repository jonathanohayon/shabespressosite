/** Sends e-mails through Resend. */

import { Resend } from "resend";
import { EMAIL_FROM } from "@/config/brand";
import type { PickupPoint } from "@/lib/catalog/types";
import type { SendOutcome } from "@/lib/orders/types";
import { foreignOf, type Order } from "@/lib/payment/order";
import { renderNoticeEmail, renderOrderEmail } from "./render";

const TIMEOUT_MS = 10_000;

export async function sendOrderEmail(
  order: Order,
  to: string,
  audience: "customer" | "shop",
  pickupPoint: PickupPoint | null,
  replyTo: string | null,
): Promise<SendOutcome> {
  const { subject, html } = renderOrderEmail({ ...order, orderId: order.id, pickupPoint, foreign: foreignOf(order) });
  return sendEmail({ to, subject, html, ...(replyTo && { replyTo }) }, `order/${audience}/${order.id}`);
}

/** Tells the buyer that the order has left, or waits at the pickup point. */
export async function sendNoticeEmail(order: Order, pickupPoint: PickupPoint | null, replyTo: string | null): Promise<SendOutcome> {
  const { subject, html } = renderNoticeEmail({ ...order, orderId: order.id, pickupPoint });
  // Marked again after an undo, it is another e-mail.
  const key = `order/notice/${order.id}/${order.handedAt?.getTime() ?? 0}`;
  return sendEmail({ to: order.customer.email, subject, html, ...(replyTo && { replyTo }) }, key);
}

/**
 * "failed" only when Resend refuses the e-mail; "unknown" when it did not say.
 * Resend sends an e-mail once per key, for 24 hours.
 */
export async function sendEmail(
  message: {
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
    headers?: Record<string, string>;
  },
  idempotencyKey: string,
): Promise<SendOutcome> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[email] RESEND_API_KEY missing");
    return "failed";
  }

  // The SDK takes no abort signal, so the wait is bounded here.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SendOutcome>((resolve) => {
    timer = setTimeout(() => resolve("unknown"), TIMEOUT_MS);
  });
  const sending = new Resend(apiKey).emails
    .send({ from: EMAIL_FROM, ...message }, { idempotencyKey })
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
