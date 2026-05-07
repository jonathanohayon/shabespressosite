/**
 * Public email API: send the order-confirmation through Resend.
 * Strings + HTML come from sibling modules so the preview route can
 * reuse the exact same template.
 */

import { Resend } from "resend";
import { EMAIL_FROM } from "@/config/brand";
import { renderOrderEmail, type RenderInput } from "./render";

export type SendOrderEmailInput = RenderInput;

export async function sendOrderConfirmation(input: SendOrderEmailInput) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY manquant");

  const { subject, html } = renderOrderEmail(input);
  const resend = new Resend(apiKey);

  return resend.emails.send({
    from: EMAIL_FROM,
    to: input.customer.email,
    subject,
    html,
  });
}

export { renderOrderEmail } from "./render";
export { EMAIL_STRINGS } from "./strings";
