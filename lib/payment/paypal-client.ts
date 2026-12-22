/** Browser side of a PayPal payment. The amount and the capture belong to the server. */

import { forgetAttempt, readConfirmation, readRefusal, type Confirmation, type Refusal } from "./checkout-client";

/** `declined`, `not_completed`: certain that no money was taken. `unknown`: never invite a second payment. */
export type Capture =
  | { state: "paid"; confirmation: Confirmation }
  /** Paid by another means: PayPal took nothing. */
  | { state: "already_paid"; orderId: string }
  | { state: "declined" | "not_completed" | "unknown" };

const post = (path: string, body: unknown) =>
  fetch(`/api/paypal/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** The order is paid: the next purchase is another attempt. */
function paidOrder(data: { error?: unknown; orderId?: unknown } | null): string | null {
  if (data?.error !== "already_paid" || typeof data.orderId !== "string") return null;
  forgetAttempt();
  return data.orderId;
}

/** `request` is the body of a card payment too, so both means are priced and refused alike. */
export async function createPayPalOrder(request: object): Promise<OpenPayment | { paid: string } | { refusal: Refusal }> {
  try {
    const res = await post("create-order", request);
    const data = await res.json().catch(() => null);
    const paid = paidOrder(data);
    if (paid) return { paid };
    if (!res.ok) return { refusal: readRefusal(res.status, data) };
    if (typeof data?.paypalOrderId === "string" && typeof data.orderId === "string") {
      return { paypalOrderId: data.paypalOrderId, orderId: data.orderId };
    }
  } catch {
    // No connection: nothing was created that a buyer could pay.
  }
  return { refusal: { kind: "payment_unavailable" } };
}

/** Safe to call again: the server takes the money once. Anything unclear is "unknown". */
export async function capturePayPal(paypalOrderId: string): Promise<Capture> {
  try {
    const res = await post("capture", { paypalOrderId });
    const data = await res.json();
    if (data?.ok === true) {
      forgetAttempt();
      return { state: "paid", confirmation: readConfirmation(data) };
    }
    const orderId = data?.ok === false && paidOrder(data);
    if (orderId) return { state: "already_paid", orderId };
    if (data?.ok === false && (data.error === "declined" || data.error === "not_completed")) return { state: data.error };
  } catch {
    // The payment may have gone through all the same.
  }
  return { state: "unknown" };
}

export type OpenPayment = { paypalOrderId: string; orderId: string };

const OPEN_KEY = "shabespresso:paypal-open";

/** A payment the buyer approved and whose end is not known yet: a reload must not offer to pay again. */
export function openPayment(): OpenPayment | null {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(OPEN_KEY) ?? "null");
    return typeof saved?.paypalOrderId === "string" && typeof saved.orderId === "string" ? saved : null;
  } catch {
    return null;
  }
}

export function rememberOpenPayment(payment: OpenPayment | null): void {
  try {
    if (payment) window.sessionStorage.setItem(OPEN_KEY, JSON.stringify(payment));
    else window.sessionStorage.removeItem(OPEN_KEY);
  } catch {
    // Storage blocked: the message on screen is all there is.
  }
}

/** For the success page: anything but a paid answer is "not confirmed", never "pay again". */
export async function confirmPayPal(paypalOrderId: string): Promise<Confirmation> {
  const result = await capturePayPal(paypalOrderId);
  return result.state === "paid" ? result.confirmation : { screen: "not_confirmed" };
}
