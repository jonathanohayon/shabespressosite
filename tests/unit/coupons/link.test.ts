// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shareMessage, shareNote } from "@/components/admin/coupons/coupon";
import { usePromo } from "@/components/cart/use-promo";
import { codeInLink, couponLink, saveCode, savedCode } from "@/lib/coupons/link";
import type { Coupon } from "@/lib/coupons/types";

const rule = { code: "WELCOME", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false } as const;

describe("coupon link", () => {
  it.each(["WELCOME", "ÉTÉ_26", "חורף-26"])("brings the code %s to the machine", (code) => {
    const url = new URL(couponLink("https://shop.example", "he", "soprano-shabespresso", code));
    expect(url.pathname).toBe("/he/products/soprano-shabespresso");
    expect(codeInLink(url.search)).toBe(code);
    // Another parameter, such as one added by an app, changes nothing.
    expect(codeInLink(`${url.search}&fbclid=x`)).toBe(code);
  });

  it("has no code without a usable parameter", () => {
    expect(codeInLink("")).toBeNull();
    expect(codeInLink("?coupon=%20")).toBeNull();
    expect(codeInLink(`?coupon=${"x".repeat(500)}`)).toHaveLength(40);
  });
});

describe("the code kept for the cart", () => {
  let promo: ReturnType<typeof usePromo>;
  let root: Root;
  function Probe() {
    promo = usePromo();
    return null;
  }
  const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    window.localStorage.clear();
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Probe)));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("stays while it works, and goes when the buyer removes it", async () => {
    answer(200, { ok: true, coupon: rule });
    await act(() => promo.apply("welcome"));
    expect(savedCode()).toBe("WELCOME");
    await act(async () => promo.remove());
    expect(savedCode()).toBeNull();
  });

  it.each([["not_valid", null], ["expired", null], ["used_up", null], ["not_applicable", "WELCOME"]])("refused as %s: keeps %s", async (reason, kept) => {
    saveCode("WELCOME");
    answer(409, { error: "coupon_refused", reason });
    await act(() => promo.apply("WELCOME"));
    expect(promo.refusal).toEqual({ reason });
    expect(savedCode()).toBe(kept);
  });

  it("stays when the shop cannot answer", async () => {
    saveCode("WELCOME");
    answer(503, {});
    await act(() => promo.apply("WELCOME"));
    expect(savedCode()).toBe("WELCOME");
  });
});

describe("sharing from the admin", () => {
  const coupon: Coupon = { ...rule, id: "1", name: "Test", startsOn: "2026-12-01", endsOn: null, maxUses: 3, oncePerCustomer: false, active: true, uses: 0 };
  const machine = { id: "a", name: "Soprano", price: 249 };
  const plain = (text: string) => text.replace(/\u00a0/g, " ");

  it("warns when the link would not give the discount", () => {
    const note = (change: Partial<Coupon>) => shareNote({ ...coupon, ...change }, machine, "2026-12-28");
    expect(note({})).toBeNull();
    expect(note({ active: false })).toContain("n’est plus actif");
    expect(note({ uses: 3 })).toContain("n’est plus actif");
    expect(note({ startsOn: "2027-01-01" })).toContain("commence");
    expect(note({ minimumSubtotal: 249 })).toBeNull();
    expect(note({ type: "buy_get", value: 2, freeQuantity: 1 })).toContain("3 machines");
    expect(note({ type: "fixed_price", value: 249, productId: "a" })).toContain("ne donne rien");
    expect(note({ minimumSubtotal: 250 })).toContain("ne suffit pas");
  });

  it("writes the message in the buyer's language", () => {
    expect(plain(shareMessage(coupon, "Soprano", "fr", "L"))).toBe("Soprano : 10 % de réduction avec le code WELCOME. Il est déjà dans le lien :\nL");
    expect(shareMessage({ ...coupon, type: "amount", value: 50 }, "Soprano", "en", "L")).toBe("Soprano: ₪50 off with code WELCOME. It is already in the link:\nL");
    expect(shareMessage({ ...coupon, type: "free_shipping", value: 0 }, "Soprano", "he", "L")).toContain("משלוח חינם");
    expect(shareMessage({ ...coupon, type: "fixed_price", value: 199 }, "Soprano", "en", "L")).toContain("Soprano: only ₪199 with code WELCOME");
    expect(shareMessage({ ...coupon, type: "buy_get", value: 2, freeQuantity: 1 }, "Soprano", "fr", "L")).toContain("Soprano : 2 achetées, 1 offerte avec le code");
  });
});
