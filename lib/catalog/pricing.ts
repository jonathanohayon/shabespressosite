/** The one rule that turns a base product and an override into a price. Pure. */

import type { Product } from "@/lib/products";
import { isShopDate, shopDate } from "./dates";
import type { ProductOverride, PublicCatalog, Sale, SellableProduct, WholeShekels } from "./types";

export const MAX_PRICE = 99_999;

export const NO_OVERRIDE: ProductOverride = {
  price: null,
  sale: null,
  available: true,
  deliveryAbroad: null,
};

export type OverrideError =
  | "invalid_price"
  | "invalid_sale_price"
  | "sale_not_below_price"
  | "invalid_sale_dates"
  | "invalid_delivery_abroad";

const isPrice = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_PRICE;

/** Every reason an override cannot be saved; empty = valid. */
export function overrideErrors(base: Product, override: ProductOverride): OverrideError[] {
  const errors: OverrideError[] = [];
  const { price, sale, deliveryAbroad } = override;
  if (price !== null && !isPrice(price)) errors.push("invalid_price");
  if (deliveryAbroad !== null && deliveryAbroad !== 0 && !isPrice(deliveryAbroad)) {
    errors.push("invalid_delivery_abroad");
  }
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
    deliveryAbroad: override.deliveryAbroad,
  };
}

/**
 * Delivery to the buyer's door, for the server and the cart. Abroad, machines with
 * a fee of their own pay it each and the others add nothing; with none of them, the
 * general fee is paid once.
 */
export function homeDeliveryFee(
  country: string,
  lines: { id: string; quantity: number }[],
  { delivery, products }: Pick<PublicCatalog, "delivery" | "products">,
): WholeShekels {
  if (country === "IL") return delivery.israel;
  const own = lines.flatMap(({ id, quantity }) => {
    const fee = products.find((p) => p.id === id)?.deliveryAbroad ?? null;
    return fee === null ? [] : [fee * quantity];
  });
  return own.length ? own.reduce((sum, fee) => sum + fee, 0) : delivery.international;
}
