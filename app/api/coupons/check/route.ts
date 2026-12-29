import { NextResponse } from "next/server";
import { callerIp } from "@/lib/caller-ip";
import { findCoupon } from "@/lib/coupons/check";
import type { CouponRule } from "@/lib/coupons/discount";
import { refuse, refuseCoupon } from "@/lib/payment/checkout";
import { readJson } from "@/lib/payment/read-json";

/**
 * For the cart: the rule behind a code, or why it cannot be used. Whether it fits the cart is
 * worked out there, each time the cart changes. The checkout checks everything again.
 */
export async function POST(req: Request) {
  const { code } = ((await readJson(req, 5_000)) ?? {}) as Record<string, unknown>;
  if (typeof code !== "string") return refuse({ error: "invalid_request" }, 400);
  try {
    const found = await findCoupon(code, callerIp(req));
    if (!found.ok) return refuseCoupon(found);
    const { type, value, freeQuantity, productId, minimumSubtotal, oncePerOrder } = found.coupon;
    const rule: CouponRule = { code: found.coupon.code, type, value, freeQuantity, productId, minimumSubtotal, oncePerOrder };
    return NextResponse.json({ ok: true, coupon: rule });
  } catch (error) {
    console.error("[coupon] not checked", { code: (error as { code?: string }).code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
}
