import { NextResponse } from "next/server";
import { callerIp } from "@/lib/caller-ip";
import { getCheckoutCatalog } from "@/lib/catalog";
import { findCoupon } from "@/lib/coupons/check";
import { applyCoupon, type CouponRule } from "@/lib/coupons/discount";
import { refuse, refuseCoupon } from "@/lib/payment/checkout";
import { parseItems } from "@/lib/payment/order";
import { readJson } from "@/lib/payment/read-json";

/** For the cart: the rule behind a code, or why it cannot be used. The checkout checks everything again. */
export async function POST(req: Request) {
  const { code, items: sent } = ((await readJson(req, 5_000)) ?? {}) as Record<string, unknown>;
  if (typeof code !== "string") return refuse({ error: "invalid_request" }, 400);
  try {
    const items = parseItems(sent, (await getCheckoutCatalog()).products);
    if (!items) return refuse({ error: "invalid_items" }, 400);
    const found = await findCoupon(code, callerIp(req));
    if (!found.ok) return refuseCoupon(found);
    const { type, value, productId, minimumSubtotal, oncePerOrder } = found.coupon;
    const rule: CouponRule = { code: found.coupon.code, type, value, productId, minimumSubtotal, oncePerOrder };
    const applied = applyCoupon(rule, items.map(({ product, quantity }) => ({ ...product, quantity })), null);
    return applied.ok ? NextResponse.json({ ok: true, coupon: rule }) : refuseCoupon(applied);
  } catch (error) {
    console.error("[coupon] not checked", { code: (error as { code?: string }).code });
    return refuse({ error: "payment_unavailable" }, 502);
  }
}
