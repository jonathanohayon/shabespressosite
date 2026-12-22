/** Browser side of the checkout: request shape, and what the success page shows. */

import { PICKUP_CITIES, type PickupCity } from "@/config/shipping";
import { pickupCityLabel } from "@/lib/cities";
import type { Customer } from "@/lib/hyp";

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

const ATTEMPT_KEY = "shabespresso:checkout-attempt";

/** The same id for every payment link of this tab until an order is paid. */
export function checkoutAttemptId(): string | undefined {
  try {
    const known = window.sessionStorage.getItem(ATTEMPT_KEY);
    if (known) return known;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(ATTEMPT_KEY, id);
    return id;
  } catch {
    return undefined; // storage blocked: the server counts each link alone
  }
}

export type SuccessScreen =
  | "nothing_to_confirm"
  | "not_completed"
  | "not_confirmed"
  | "confirmed"
  | "confirmed_follow_up";

/** `pickupCity` is set only for a confirmed pickup order. */
export type Confirmation = { screen: SuccessScreen; pickupCity?: PickupCity };

/** How the buyer gets the order: pickup at the chosen city, or delivery. */
export function handoverText(
  t: (key: "pickup" | "delivery", values?: { city: string }) => string,
  locale: string,
  pickupCity?: PickupCity,
): string {
  return pickupCity
    ? t("pickup", { city: pickupCityLabel(pickupCity, locale) })
    : t("delivery");
}

/** Asks the server about the payment; anything but its `ok: true` is not paid. */
export async function confirmPayment(query: string): Promise<Confirmation> {
  if (!new URLSearchParams(query).get("Order")) return { screen: "nothing_to_confirm" };

  try {
    const res = await fetch("/api/hyp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    if (data?.ok === true) {
      try {
        window.sessionStorage.removeItem(ATTEMPT_KEY);
      } catch {
        // Storage blocked: there was nothing to forget.
      }
      const failed = [data.invoice, data.email].some((s) => s === "failed" || s === "unknown");
      return {
        screen: failed ? "confirmed_follow_up" : "confirmed",
        pickupCity: PICKUP_CITIES.find((c) => c === data.pickupCity),
      };
    }
    return {
      screen: data?.error === "payment_not_completed" ? "not_completed" : "not_confirmed",
    };
  } catch {
    return { screen: "not_confirmed" };
  }
}
