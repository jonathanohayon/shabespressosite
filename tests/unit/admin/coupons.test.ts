import { describe, expect, it } from "vitest";
import { couponStatus, problem, summary, warnings } from "@/components/admin/coupons/coupon";
import { couponErrors } from "@/lib/coupons/rules";
import type { Coupon } from "@/lib/coupons/types";

const TODAY = "2026-12-23";
const machines = [{ id: "a", name: "Soprano", price: 295 }, { id: "b", name: "Baryton", price: 1920 }];
const coupon: Coupon = {
  id: "1", code: "WELCOME", name: "Test", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false,
  startsOn: "2026-12-01", endsOn: null, maxUses: 3, oncePerCustomer: false, active: true, uses: 0,
};

describe("coupon status", () => {
  it.each([
    [{}, "active"],
    [{ endsOn: TODAY }, "active"],
    [{ startsOn: "2026-12-24" }, "scheduled"],
    [{ endsOn: "2026-12-22" }, "expired"],
    [{ uses: 3 }, "used_up"],
    [{ uses: 4 }, "used_up"],
    [{ active: false, uses: 3 }, "inactive"],
  ])("%o is %s", (change, status) => {
    expect(couponStatus({ ...coupon, ...change }, TODAY)).toBe(status);
  });
});

describe("coupon in plain words", () => {
  const plain = (change: Partial<Coupon>) => summary({ ...coupon, ...change }, machines, TODAY).replace(/[\u00a0\u202f]/g, " ");
  it("says what is given, on what, until when and how often", () => {
    expect(plain({})).toBe("10 % sur tous les produits, sur chaque machine concernée, sans date de fin, 3 utilisations.");
    expect(plain({ type: "amount", value: 50, productId: "a", oncePerOrder: true, maxUses: 1, oncePerCustomer: true, startsOn: "2027-01-01", endsOn: "2027-01-31" })).toBe(
      "50 ₪ sur Soprano, une fois par commande, sur la machine la moins chère, à partir du 1 janvier 2027, jusqu’au 31 janvier 2027 inclus, 1 utilisation, une seule par client.",
    );
    expect(plain({ type: "free_shipping", value: 0, minimumSubtotal: 1000, maxUses: null })).toBe(
      "Livraison offerte dès 1 000 ₪ de machines, sans date de fin, utilisations illimitées.",
    );
  });
});

describe("a sale price and free machines, in plain words", () => {
  const plain = (change: Partial<Coupon>) => summary({ ...coupon, ...change }, machines, TODAY).replace(/[\u00a0\u202f]/g, " ");
  it("reads well", () => {
    expect(plain({ type: "fixed_price", value: 199, productId: "a" })).toBe("Prix de 199 ₪ sur Soprano, sur chaque machine concernée, sans date de fin, 3 utilisations.");
    expect(plain({ type: "buy_get", value: 2, freeQuantity: 1 })).toBe(
      "2 achetées, 1 offerte sur tous les produits, une fois par commande, la moins chère est offerte, sans date de fin, 3 utilisations.",
    );
  });
});

describe("coupon warnings", () => {
  const count = (change: Partial<Coupon>) => warnings({ ...coupon, ...change }, machines).length;
  it("warns of a machine at 0 without a limit, and of a code without any end", () => {
    expect(count({ value: 100 })).toBe(0);
    expect(count({ value: 100, maxUses: null })).toBe(2);
    expect(count({ value: 100, maxUses: null, endsOn: TODAY })).toBe(1);
    expect(count({ type: "amount", value: 295, maxUses: null, endsOn: TODAY })).toBe(1);
    expect(count({ type: "amount", value: 294, maxUses: null, endsOn: TODAY })).toBe(0);
    expect(count({ type: "amount", value: 295, productId: "b", maxUses: null, endsOn: TODAY })).toBe(0);
    expect(count({ maxUses: null })).toBe(1);
    expect(count({ type: "fixed_price", value: 295, productId: "a" })).toBe(1);
    expect(count({ type: "fixed_price", value: 294, productId: "a" })).toBe(0);
  });
});

describe("coupon form errors", () => {
  it("puts each one next to its field", () => {
    const wrong = { ...coupon, code: "a", name: "", value: NaN, productId: "", startsOn: "", maxUses: 0 };
    expect(couponErrors(wrong, ["a", "b"]).map((e) => problem(e, wrong).field)).toEqual(["code", "name", "value", "product", "startsOn", "maxUses"]);
    expect(problem("invalid_dates", { ...coupon, endsOn: "2026-11-01" }).field).toBe("endsOn");
  });
});
