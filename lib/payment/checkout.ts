/** What every means of payment does first: read the request and price it from today's catalogue. */
import "server-only";

import { NextResponse } from "next/server";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { callerIp } from "@/lib/caller-ip";
import { getCheckoutCatalog } from "@/lib/catalog";
import type { PublicCatalog } from "@/lib/catalog/types";
import { alreadyUsedBy, findCoupon, type CodeRefusal } from "@/lib/coupons/check";
import type { Coupon } from "@/lib/coupons/types";
import type { Rates } from "@/lib/exchange-rate";
import { getRates } from "@/lib/orders/rates";
import { paidOrderOf } from "@/lib/orders/store";
import type { CreatePaymentError } from "./checkout-contract";
import { parseConsent, type Consent } from "./consent";
import { buildOrderDraft, couponRefused, type OrderDraft } from "./order";
import { readJson } from "./read-json";

const ATTEMPT_ID = /^[\w-]{8,64}$/;

export const refuse = (body: CreatePaymentError, status: number) => NextResponse.json(body, { status });

export function refuseCoupon(refusal: CodeRefusal): NextResponse {
  if (refusal.reason !== "too_many_tries") return refuse(couponRefused(refusal), 409);
  const { retryAfterSeconds } = refusal;
  const res = refuse({ error: "too_many_tries", retryAfterSeconds }, 429);
  res.headers.set("Retry-After", String(retryAfterSeconds));
  return res;
}

export type Checkout = { draft: OrderDraft; attemptId: string | null; consent: Consent };

/** `paidOrderId`: the attempt is paid already, which matters more than what is wrong with its coupon. */
export type Refused = { refusal: NextResponse; paidOrderId?: string };

/** `foreign`: this means of payment can take dollars and euros. `free`: only for a total of 0, which the others refuse. */
export async function readCheckout(req: Request, { foreign = false, free = false } = {}): Promise<Checkout | Refused> {
  if (!ONLINE_PAYMENT_OPEN) return { refusal: refuse({ error: "checkout_closed" }, 503) };

  const body = await readJson(req);
  const { attemptId: sentId, marketingConsent, coupon: code } = (body ?? {}) as Record<string, unknown>;
  const attemptId = typeof sentId === "string" && ATTEMPT_ID.test(sentId) ? sentId : null;
  if (code !== undefined && code !== null && typeof code !== "string") return { refusal: refuse({ error: "invalid_request" }, 400) };
  let catalog: PublicCatalog;
  let rates: Rates | undefined;
  try {
    catalog = await getCheckoutCatalog();
    if (foreign) rates = await getRates();
  } catch (error) {
    // Without today's prices nothing is sold, rather than sold at an old price.
    console.error("[catalog] prices unavailable, nothing to pay", {
      code: (error as { code?: string }).code,
    });
    return { refusal: refuse({ error: "payment_unavailable" }, 502) };
  }
  let coupon: Coupon | null = null;
  /** The buyer's own order may be what used the coupon up, when its answer was lost on the way. */
  const couponProblem = async (refusal: CodeRefusal): Promise<Refused> => {
    const paidOrderId = await paidOrderOf(attemptId);
    if (!paidOrderId) return { refusal: refuseCoupon(refusal) };
    return { refusal: refuse({ error: "already_paid", orderId: paidOrderId }, 409), paidOrderId };
  };
  const couponUnavailable = (error: unknown): Refused => {
    console.error("[coupon] not checked, nothing to pay", { code: (error as { code?: string }).code });
    return { refusal: refuse({ error: "payment_unavailable" }, 502) };
  };
  if (code) {
    try {
      const found = await findCoupon(code, callerIp(req));
      if (!found.ok) return await couponProblem(found);
      coupon = found.coupon;
    } catch (error) {
      return couponUnavailable(error);
    }
  }
  const result = buildOrderDraft(body, catalog, rates, coupon);
  if (!result.ok) {
    const { problem } = result;
    const conflict = ["price_changed", "unavailable", "coupon_refused"].includes(problem.error);
    return { refusal: refuse(problem, conflict ? 409 : 400) };
  }
  const { draft } = result;
  if (coupon) {
    try {
      if (await alreadyUsedBy(coupon, draft.customer.email, callerIp(req))) return await couponProblem({ reason: "already_used" });
    } catch (error) {
      return couponUnavailable(error);
    }
  }
  if (free && draft.total !== 0) {
    const { total: amount, currency } = draft.foreign ?? { total: draft.total, currency: undefined };
    return { refusal: refuse({ error: "price_changed", amount, ...(currency && { currency }) }, 409) };
  }
  if (!free && draft.total === 0) return { refusal: refuse({ error: "nothing_to_pay" }, 409) };
  return {
    draft,
    attemptId,
    consent: parseConsent(marketingConsent),
  };
}
