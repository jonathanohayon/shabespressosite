/** Browser side of the checkout: request shape, and what the success page shows. */

import type { Customer } from "@/lib/hyp";
import { loadOrderToken } from "./order-storage";

export type CheckoutShipping =
  | { method: "pickup"; pickupCity: string }
  | { method: "home" };

/** Only choices are sent; the server decides every amount. Null = not sellable. */
export function toCheckoutRequest(
  locale: string,
  items: { product: { id: string }; quantity: number }[],
  customer: Customer,
  shipping: CheckoutShipping,
) {
  const { country, firstName, lastName, email, phone, address, city, zip } = customer;
  // The request has no country for a pickup, so this cannot be left to the server.
  if (shipping.method === "pickup" && country !== "IL") return null;
  return {
    locale,
    items: items.map(({ product, quantity }) => ({ id: product.id, quantity })),
    shipping:
      shipping.method === "pickup"
        ? { method: "pickup" as const, city: shipping.pickupCity }
        : { method: "home" as const, country },
    customer: { firstName, lastName, email, phone, address, city, ...(zip ? { zip } : {}) },
  };
}

export type SuccessScreen =
  | "nothing_to_confirm"
  | "not_completed"
  | "not_confirmed"
  | "confirmed"
  | "confirmed_follow_up";

/** Asks the server about the payment; anything but its `ok: true` is not paid. */
export async function confirmPayment(
  query: string,
  getStorage: () => Storage,
): Promise<SuccessScreen> {
  const orderId = new URLSearchParams(query).get("Order");
  if (!orderId) return "nothing_to_confirm";
  let orderToken: string | null = null;
  try {
    orderToken = loadOrderToken(getStorage(), orderId);
  } catch {
    // Storage blocked by the browser: same as no token.
  }
  if (!orderToken) return "nothing_to_confirm";

  try {
    const res = await fetch("/api/hyp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderToken, query }),
    });
    const data = await res.json();
    if (data?.ok === true) {
      return data.invoice === "failed" || data.email === "failed"
        ? "confirmed_follow_up"
        : "confirmed";
    }
    return data?.error === "payment_not_completed" ? "not_completed" : "not_confirmed";
  } catch {
    return "not_confirmed";
  }
}
