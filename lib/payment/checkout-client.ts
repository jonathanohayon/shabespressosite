/** Browser side of the checkout: request shape, and what the success page shows. */

import type { Currency } from "@/config/currencies";
import { CONSENT_VERSION } from "@/config/marketing-consent";
import type { Customer } from "@/lib/hyp";
import { readCouponRefusal, type PromoRefusal } from "@/lib/coupons/client";

export type CheckoutShipping =
  | { method: "pickup"; pickupCity: string }
  | { method: "home" };

/** Only choices are sent; the server decides every amount. Null = not sellable. */
export function toCheckoutRequest(
  locale: string,
  items: { product: { id: string }; quantity: number }[],
  customer: Customer,
  shipping: CheckoutShipping,
  marketing: boolean,
  coupon: string | null = null,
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
    marketingConsent: { accepted: marketing, version: CONSENT_VERSION },
    ...(coupon ? { coupon } : {}),
  };
}

/** Why the server gave no payment link, as far as the buyer is concerned. */
export type Refusal =
  /** `amount`: what the order costs now. In shekels after another currency: not that one any more. */
  | { kind: "price_changed"; amount: number; currency: Currency }
  | { kind: "unavailable"; productIds: string[] }
  /** The promo code does not count for this order. Never go on at the full price without a yes. */
  | ({ kind: "coupon_refused" } & PromoRefusal)
  | { kind: "invalid" }
  /** This attempt was paid already, by any means. */
  | { kind: "already_paid"; orderId: string }
  | { kind: "payment_unavailable" };

/** `body` is null when the reply was not JSON, as from a server that is restarting. */
export function readRefusal(status: number, body: unknown): Refusal {
  const { error, amount, currency, productIds, orderId } = (body ?? {}) as Record<string, unknown>;
  if (status === 409 && error === "price_changed" && typeof amount === "number") {
    return { kind: "price_changed", amount, currency: currency === "USD" || currency === "EUR" ? currency : "ILS" };
  }
  if (status === 409 && error === "unavailable" && Array.isArray(productIds)) {
    return { kind: "unavailable", productIds: productIds.filter((id) => typeof id === "string") };
  }
  // The page still showed a total to pay: the buyer sees 0, then confirms without paying.
  if (status === 409 && error === "nothing_to_pay") return { kind: "price_changed", amount: 0, currency: "ILS" };
  const coupon = readCouponRefusal(status, body);
  if (coupon) return { kind: "coupon_refused", ...coupon };
  if (status === 409 && error === "already_paid" && typeof orderId === "string") {
    return { kind: "already_paid", orderId };
  }
  return { kind: status === 400 ? "invalid" : "payment_unavailable" };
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

/** For a confirmed pickup order: the point's name, in the language of the order, and its id. */
export type Confirmation = { screen: SuccessScreen; pickupCity?: string; pickupCityId?: string };

/** How the buyer gets the order: pickup at the chosen city, or delivery. */
export function handoverText(
  t: (key: "pickup" | "delivery", values?: { city: string }) => string,
  pickupCity?: string,
): string {
  return pickupCity ? t("pickup", { city: pickupCity }) : t("delivery");
}

/** What the server says of a paid order, whatever the means of payment. */
export function readConfirmation(data: Record<string, unknown>): Confirmation {
  const failed = [data.invoice, data.email].some((s) => s === "failed" || s === "unknown");
  return {
    screen: failed ? "confirmed_follow_up" : "confirmed",
    pickupCity: typeof data.pickupCity === "string" ? data.pickupCity : undefined,
    pickupCityId: typeof data.pickupCityId === "string" ? data.pickupCityId : undefined,
  };
}

/** The order is paid: the next one is another attempt. */
export function forgetAttempt(): void {
  try {
    window.sessionStorage.removeItem(ATTEMPT_KEY);
  } catch {
    // Storage blocked: there was nothing to forget.
  }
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
      forgetAttempt();
      return readConfirmation(data);
    }
    return {
      screen: data?.error === "payment_not_completed" ? "not_completed" : "not_confirmed",
    };
  } catch {
    return { screen: "not_confirmed" };
  }
}
