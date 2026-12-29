/** Browser side of promo codes: what the server answers. The discount itself is `applyCoupon`. */

import type { CouponMismatch, CouponRule } from "./discount";

const REASONS = ["not_valid", "expired", "used_up", "already_used", "not_applicable"] as const;

/** `minutes`: with "too_many_tries". `unavailable`: no usable answer. */
export type PromoRefusal =
  | { reason: (typeof REASONS)[number] | "unavailable" }
  | Exclude<CouponMismatch, { reason: "not_applicable" }>
  | { reason: "too_many_tries"; minutes: number };

/** null = the reply is not about the code. */
export function readCouponRefusal(status: number, body: unknown): PromoRefusal | null {
  const { error, reason, minimum, quantity, free, retryAfterSeconds } = (body ?? {}) as Record<string, unknown>;
  if (status === 429 && error === "too_many_tries") {
    return { reason: "too_many_tries", minutes: Math.max(1, Math.ceil(Number(retryAfterSeconds) / 60) || 1) };
  }
  if (status !== 409 || error !== "coupon_refused") return null;
  if (reason === "minimum_not_reached") return typeof minimum === "number" ? { reason, minimum } : { reason: "not_valid" };
  if (reason === "quantity_not_reached") {
    return typeof quantity === "number" && typeof free === "number" ? { reason, quantity, free } : { reason: "not_valid" };
  }
  return { reason: REASONS.find((known) => known === reason) ?? "not_valid" };
}

/**
 * Asks the shop for the rule of a code; the cart then works out by itself the discount, or
 * what is missing, so that a code counts as soon as the cart fits it.
 */
export async function checkCoupon(code: string): Promise<{ rule: CouponRule } | PromoRefusal> {
  try {
    const res = await fetch("/api/coupons/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim() }),
    });
    const data = await res.json();
    if (res.ok && data?.ok === true && data.coupon) return { rule: data.coupon };
    return readCouponRefusal(res.status, data) ?? { reason: "unavailable" };
  } catch {
    return { reason: "unavailable" };
  }
}
