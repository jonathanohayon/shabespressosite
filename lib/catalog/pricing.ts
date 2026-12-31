/** The one rule that turns a base product and an override into a price. Pure. */

import { ACCESSORY_DELIVERY_COST } from "@/config/shipping";
import { accessories, type Product } from "@/lib/products";
import { isShopDate, shopDate } from "./dates";
import type { ProductOverride, PublicCatalog, Sale, SellableProduct, WholeShekels } from "./types";

export const MAX_PRICE = 99_999;

export const NO_OVERRIDE: ProductOverride = {
  price: null,
  sale: null,
  available: true,
  deliveryAbroad: null,
  deliveryAbroadUsd: null,
  customs: false,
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
  const { price, sale, deliveryAbroad, deliveryAbroadUsd } = override;
  if (price !== null && !isPrice(price)) errors.push("invalid_price");
  if ([deliveryAbroad, deliveryAbroadUsd].some((fee) => fee !== null && fee !== 0 && !isPrice(fee))) {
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

/** Used only until the Bank of Israel has answered once. */
export const USUAL_DOLLAR = 35_000;

/** Down, because a buyer in dollars sees the shekels rounded up: $99 stays $99. */
export const dollarsToShekels = (dollars: number, tenThousandths: number): WholeShekels =>
  Math.floor((dollars * tenThousandths) / 10_000);

/** `dollar`: shekels for one dollar, in ten-thousandths. */
export function toSellable(base: Product, override: ProductOverride, now: Date, dollar = USUAL_DOLLAR): SellableProduct {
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
    deliveryAbroad:
      override.deliveryAbroadUsd === null ? override.deliveryAbroad : dollarsToShekels(override.deliveryAbroadUsd, dollar),
    customs: override.customs,
  };
}

/** No machine in the order: it is delivered, and cannot be picked up. */
export const accessoriesOnly = (lines: { id: string }[]): boolean =>
  lines.length > 0 && lines.every(({ id }) => accessories.some((a) => a.id === id));

/**
 * Delivery to the buyer's door, for the server and the cart. Abroad, machines with
 * a fee of their own pay it each and the others add nothing; with none of them, the
 * general fee is paid once. Accessories alone have one price for the whole world.
 */
export function homeDeliveryFee(
  country: string,
  lines: { id: string; quantity: number }[],
  { delivery, products }: Pick<PublicCatalog, "delivery" | "products">,
): WholeShekels {
  if (accessoriesOnly(lines)) return ACCESSORY_DELIVERY_COST;
  if (country === "IL") return delivery.israel;
  const own = lines.flatMap(({ id, quantity }) => {
    const fee = products.find((p) => p.id === id)?.deliveryAbroad ?? null;
    return fee === null ? [] : [fee * quantity];
  });
  return own.length ? own.reduce((sum, fee) => sum + fee, 0) : delivery.international;
}
