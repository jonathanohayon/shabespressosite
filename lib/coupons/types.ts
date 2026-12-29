/** Coupons between the admin screens and the server. Browser-safe: types only. */

import type { ShopDate } from "@/lib/catalog/dates";
import type { CouponMismatch, CouponRule } from "./discount";

/** What the admin's form sends. */
export type CouponInput = CouponRule & {
  /** For the shop only: never sent to a buyer. */
  name: string;
  /** Both days are included. */
  startsOn: ShopDate;
  /** null = no end. */
  endsOn: ShopDate | null;
  /** null = no limit. */
  maxUses: number | null;
  /** By e-mail address. */
  oncePerCustomer: boolean;
};

export type Coupon = CouponInput & {
  id: string;
  /** false = switched off by the shop. The dates and the limit count besides. */
  active: boolean;
  /**
   * Paid orders that used it, neither cancelled nor refunded. It can be above `maxUses`:
   * two buyers who pay at the same time are both accepted.
   */
  uses: number;
};

export type CouponSaveError =
  /** 3 to 20 letters, digits, hyphens or underscores. */
  | "invalid_code"
  /** Another coupon has it, whatever the case. A deleted one does not count. */
  | "code_taken"
  | "invalid_name"
  | "invalid_type"
  | "invalid_value"
  /** "buy_get": the number of free machines. */
  | "invalid_free_quantity"
  /** Also when "fixed_price" names no product. */
  | "unknown_product"
  | "invalid_minimum"
  /** One product and a minimum exclude each other. */
  | "product_with_minimum"
  /** Not with a minimum. */
  | "once_with_minimum"
  /** Free shipping is for the whole order: neither one product nor once per order. */
  | "shipping_for_order_only"
  /** "buy_get" is once per order by itself, and has no minimum. */
  | "buy_get_alone"
  | "invalid_dates"
  | "invalid_max_uses"
  | "unknown_coupon";

/** Why a buyer cannot use a code. */
export type CouponRefusal =
  | CouponMismatch
  /** "not_valid": unknown, switched off, or for later. "already_used": by this e-mail address. */
  | { reason: "not_valid" | "expired" | "used_up" | "already_used" };

/** What an order keeps of its coupon, in shekels. Later changes of the coupon do not reach it. */
export type OrderCoupon = Pick<CouponRule, "code" | "type" | "value"> & {
  id: string;
  /** Absent from the orders before 2026-12-29. */
  freeQuantity?: CouponRule["freeQuantity"];
  /** Taken off the products. */
  discount: number;
  /** The discount by product id, in agorot. */
  shares: Record<string, number>;
  /** The delivery that free shipping took off. */
  shippingWaived: number;
};
