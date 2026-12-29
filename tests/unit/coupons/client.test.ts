import { afterEach, describe, expect, it, vi } from "vitest";
import { checkCoupon } from "@/lib/coupons/client";
import { readRefusal, toCheckoutRequest } from "@/lib/payment/checkout-client";
import { confirmFree, placeFreeOrder } from "@/lib/payment/free-client";

const rule = { code: "WELCOME", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false };
const answer = (status: number, body: unknown) => {
  const fetch = vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe("checking a promo code", () => {
  it("gives the rule, or the reason of the refusal", async () => {
    const fetch = answer(200, { ok: true, coupon: rule });
    expect(await checkCoupon(" welcome ")).toEqual({ rule });
    expect(fetch).toHaveBeenCalledWith("/api/coupons/check", expect.objectContaining({ body: '{"code":"welcome"}' }));
    answer(409, { error: "coupon_refused", reason: "minimum_not_reached", minimum: 1000 });
    expect(await checkCoupon("x")).toEqual({ reason: "minimum_not_reached", minimum: 1000 });
    answer(409, { error: "coupon_refused", reason: "quantity_not_reached", quantity: 3, free: 1 });
    expect(await checkCoupon("x")).toEqual({ reason: "quantity_not_reached", quantity: 3, free: 1 });
    answer(429, { error: "too_many_tries", retryAfterSeconds: 61 });
    expect(await checkCoupon("x")).toEqual({ reason: "too_many_tries", minutes: 2 });
  });

  it.each([[409, { error: "coupon_refused", reason: "new_reason" }, "not_valid"], [503, { error: "unavailable" }, "unavailable"], [502, "<html>", "unavailable"]])(
    "stays readable on %i %o",
    async (status, body, reason) => {
      answer(status, body);
      expect(await checkCoupon("x")).toEqual({ reason });
    },
  );
});

describe("an order with a promo code", () => {
  const customer = { firstName: "T", lastName: "B", email: "t@example.test", phone: "0500000000", address: "1", city: "V", country: "IL" };
  it("sends the code only when there is one", () => {
    const send = (code?: string | null) => toCheckoutRequest("fr", [], customer, { method: "home" }, code);
    expect(send("WELCOME")).toMatchObject({ coupon: "WELCOME" });
    expect(send(null)).not.toHaveProperty("coupon");
    expect(send()).not.toHaveProperty("coupon");
  });

  it("reads a refused code apart from other refusals", () => {
    expect(readRefusal(409, { error: "coupon_refused", reason: "already_used" })).toEqual({ kind: "coupon_refused", reason: "already_used" });
    expect(readRefusal(409, { error: "nothing_to_pay" })).toEqual({ kind: "price_changed", amount: 0, currency: "ILS" });
    expect(readRefusal(409, { error: "price_changed", amount: 5 })).toEqual({ kind: "price_changed", amount: 5, currency: "ILS" });
  });
});

describe("a free order", () => {
  it("is confirmed only by the server's own ok", async () => {
    answer(200, { ok: true, confirmation: "secret", orderId: "SB1", invoice: "skipped", email: "sent" });
    expect(await placeFreeOrder({})).toEqual({ confirmation: "secret" });
    expect(await confirmFree("secret")).toMatchObject({ screen: "confirmed" });
    answer(404, { error: "not_found" });
    expect(await confirmFree("other")).toEqual({ screen: "not_confirmed" });
    answer(409, { error: "coupon_refused", reason: "used_up" });
    expect(await placeFreeOrder({})).toEqual({ refusal: { kind: "coupon_refused", reason: "used_up" } });
    answer(502, "<html>");
    expect(await placeFreeOrder({})).toEqual({ refusal: { kind: "payment_unavailable" } });
  });
});
