/** Reads and checks what the admin's form sends. Pure. */

import { isShopDate } from "@/lib/catalog/dates";
import { MAX_PRICE } from "@/lib/catalog/pricing";
import type { CouponInput, CouponSaveError } from "./types";

const CODE = /^[\p{L}\p{N}_-]{3,20}$/u;
const MAX_NAME = 60;
const MAX_USES = 1_000_000;
const TYPES = ["amount", "percent", "free_shipping", "fixed_price", "buy_get"];
/** Of machines in "buy_get", paid or free: beyond, it is a typing mistake. */
export const MAX_MACHINES = 50;

/** Two codes are the same when their keys are. `typed` is never trusted. */
export const codeKey = (typed: string): string => typed.normalize("NFKC").trim().toLowerCase();

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const number = (value: unknown) => (typeof value === "number" ? value : NaN);
const orNull = <T>(value: unknown, read: (value: unknown) => T) => (value === null ? null : read(value));

/**
 * Field by field, in a fixed order, like `lib/catalog/parse.ts`: null = not the right
 * shape; a wrong value stays wrong, for `couponErrors` to name it.
 */
export function parseCoupon(input: unknown): CouponInput | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const { code, name, type, value, freeQuantity, productId, minimumSubtotal, oncePerOrder, startsOn, endsOn, maxUses, oncePerCustomer } =
    input as Record<string, unknown>;
  if (typeof oncePerOrder !== "boolean" || typeof oncePerCustomer !== "boolean") return null;
  return {
    code: text(code).normalize("NFKC"),
    name: text(name),
    type: text(type) as CouponInput["type"],
    value: type === "free_shipping" ? 0 : number(value),
    freeQuantity: type === "buy_get" ? number(freeQuantity) : null,
    productId: orNull(productId, text),
    minimumSubtotal: orNull(minimumSubtotal, number),
    oncePerOrder,
    startsOn: text(startsOn),
    endsOn: orNull(endsOn, text),
    maxUses: orNull(maxUses, number),
    oncePerCustomer,
  };
}

/** Every reason it cannot be saved, except a code already taken; empty = valid. */
export function couponErrors(coupon: CouponInput, productIds: string[]): CouponSaveError[] {
  const { code, name, type, value, freeQuantity, productId, minimumSubtotal, oncePerOrder, startsOn, endsOn, maxUses } = coupon;
  const maxValue = type === "percent" ? 100 : type === "buy_get" ? MAX_MACHINES : MAX_PRICE;
  const errors: CouponSaveError[] = [];
  const isWhole = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;

  if (!CODE.test(code)) errors.push("invalid_code");
  if (!name || name.length > MAX_NAME) errors.push("invalid_name");
  if (!TYPES.includes(type)) errors.push("invalid_type");
  else if (type !== "free_shipping" && !isWhole(value, maxValue)) errors.push("invalid_value");
  if (type === "buy_get" && !isWhole(freeQuantity ?? NaN, MAX_MACHINES)) errors.push("invalid_free_quantity");
  // One sale price for machines of very different prices would be a mistake.
  if (productId === null ? type === "fixed_price" : !productIds.includes(productId)) errors.push("unknown_product");
  if (minimumSubtotal !== null && !isWhole(minimumSubtotal, MAX_PRICE)) errors.push("invalid_minimum");
  if (type === "free_shipping") {
    if (productId !== null || oncePerOrder) errors.push("shipping_for_order_only");
  } else if (type === "buy_get") {
    if (minimumSubtotal !== null || oncePerOrder) errors.push("buy_get_alone");
  } else if (minimumSubtotal !== null) {
    if (productId !== null) errors.push("product_with_minimum");
    if (oncePerOrder) errors.push("once_with_minimum");
  }
  if (!isShopDate(startsOn) || (endsOn !== null && (!isShopDate(endsOn) || endsOn < startsOn))) errors.push("invalid_dates");
  if (maxUses !== null && !isWhole(maxUses, MAX_USES)) errors.push("invalid_max_uses");
  return errors;
}
