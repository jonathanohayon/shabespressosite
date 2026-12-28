/** Browser side of promo codes: what the server answers. The discount itself is `applyCoupon`. */

import type { WholeShekels } from "@/lib/catalog/types";
import type { CouponRule } from "./discount";

const REASONS = ["not_valid", "expired", "used_up", "already_used", "minimum_not_reached", "not_applicable"] as const;

/** `minutes`: with "too_many_tries". `unavailable`: no usable answer. */
export type PromoRefusal =
  | { reason: Exclude<(typeof REASONS)[number], "minimum_not_reached"> | "unavailable" }
  | { reason: "minimum_not_reached"; minimum: WholeShekels }
  | { reason: "too_many_tries"; minutes: number };

/** null = the reply is not about the code. */
export function readCouponRefusal(status: number, body: unknown): PromoRefusal | null {
  const { error, reason, minimum, retryAfterSeconds } = (body ?? {}) as Record<string, unknown>;
  if (status === 429 && error === "too_many_tries") {
    return { reason: "too_many_tries", minutes: Math.max(1, Math.ceil(Number(retryAfterSeconds) / 60) || 1) };
  }
  if (status !== 409 || error !== "coupon_refused") return null;
  if (reason === "minimum_not_reached") return typeof minimum === "number" ? { reason, minimum } : { reason: "not_valid" };
  return { reason: REASONS.find((known) => known !== "minimum_not_reached" && known === reason) ?? "not_valid" } as PromoRefusal;
}

/** Asks the shop for the rule of a code; the cart then works out the discount by itself. */
export async function checkCoupon(
  code: string,
  items: { id: string; quantity: number }[],
): Promise<{ rule: CouponRule } | PromoRefusal> {
  try {
    const res = await fetch("/api/coupons/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim(), items }),
    });
    const data = await res.json();
    if (res.ok && data?.ok === true && data.coupon) return { rule: data.coupon };
    return readCouponRefusal(res.status, data) ?? { reason: "unavailable" };
  } catch {
    return { reason: "unavailable" };
  }
}
