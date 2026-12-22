/** The one rule that turns a base product and an override into a price. Pure. */

import type { Product } from "@/lib/products";
import { isShopDate, shopDate } from "./dates";
import type { ProductOverride, Sale, SellableProduct } from "./types";

export const MAX_PRICE = 99_999;

export const NO_OVERRIDE: ProductOverride = { price: null, sale: null, available: true };

export type OverrideError =
  | "invalid_price"
  | "invalid_sale_price"
  | "sale_not_below_price"
  | "invalid_sale_dates";

const isPrice = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_PRICE;

/** Every reason an override cannot be saved; empty = valid. */
export function overrideErrors(base: Product, override: ProductOverride): OverrideError[] {
  const errors: OverrideError[] = [];
  const { price, sale } = override;
  if (price !== null && !isPrice(price)) errors.push("invalid_price");
  if (sale) {
    if (!isPrice(sale.price)) errors.push("invalid_sale_price");
    else if (sale.price >= (price ?? base.price)) errors.push("sale_not_below_price");
    const { startsOn, endsOn } = sale;
    const validDays = [startsOn, endsOn].every((d) => d === null || isShopDate(d));
    if (!validDays || (startsOn && endsOn && startsOn > endsOn)) errors.push("invalid_sale_dates");
  }
  return errors;
}

function isRunning(sale: Sale, now: Date): boolean {
  const today = shopDate(now);
  return (!sale.startsOn || today >= sale.startsOn) && (!sale.endsOn || today <= sale.endsOn);
}

export function toSellable(base: Product, override: ProductOverride, now: Date): SellableProduct {
  const regular = override.price ?? base.price;
  // A sale that is no longer below the price must never raise it.
  const sale =
    override.sale && override.sale.price < regular && isRunning(override.sale, now)
      ? override.sale
      : null;
  return {
    ...base,
    price: sale ? sale.price : regular,
    regularPrice: regular,
    // Only a running sale strikes a price through, so the admin can always end it.
    originalPrice: regular,
    sale,
    available: override.available,
  };
}
