/** Rules shared by the real admin and the made-up one. Pure. */

import { LOCALES } from "@/config/locales";
import { MAX_PRICE, toSellable } from "@/lib/catalog/pricing";
import type { ProductOverride } from "@/lib/catalog/types";
import type { Localized, Product } from "@/lib/products";
import type { AdminProduct, AuditEntry, SettingsSaveError, ShopSettings } from "./types";

const MAX_CITIES = 50;
const MAX_NAME = 60;
const MAX_BANNER = 300;
const MAX_EMAIL = 254;
const CITY_ID = /^[\w-]{1,80}$/;
const EMAIL = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;

/** `before` = what is saved now. A saved city can be switched off, never removed: orders name it. */
export function settingsErrors(next: ShopSettings, before: ShopSettings): SettingsSaveError[] {
  const { delivery, pickupPoints, orderCopyEmail, banner } = next;
  const errors: SettingsSaveError[] = [];
  const isFee = (fee: number) => Number.isInteger(fee) && fee >= 0 && fee <= MAX_PRICE;
  const inAll = (texts: Localized<string>, max: number) =>
    LOCALES.every((l) => texts[l].trim() && texts[l].length <= max);

  if (!isFee(delivery.israel) || !isFee(delivery.international)) errors.push("invalid_delivery_fee");
  const ids = new Set(pickupPoints.map((p) => p.id));
  if (
    pickupPoints.length > MAX_CITIES ||
    ids.size !== pickupPoints.length ||
    !pickupPoints.every((p) => CITY_ID.test(p.id) && inAll(p.name, MAX_NAME)) ||
    !before.pickupPoints.every((p) => ids.has(p.id))
  ) {
    errors.push("invalid_pickup_point");
  }
  if (orderCopyEmail !== null && (orderCopyEmail.length > MAX_EMAIL || !EMAIL.test(orderCopyEmail))) {
    errors.push("invalid_order_copy_email");
  }
  const bannerTooLong = LOCALES.some((l) => banner.text[l].length > MAX_BANNER);
  if (bannerTooLong || (banner.enabled && !inAll(banner.text, MAX_BANNER))) {
    errors.push("invalid_banner");
  }
  return errors;
}

/** One history line per field that changed. */
export function changes<T extends object>(before: T, after: T): Omit<AuditEntry, "at" | "subject">[] {
  return (Object.keys(after) as (keyof T & string)[])
    .filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]))
    .map((field) => ({ field, oldValue: before[field], newValue: after[field] }));
}

export function toAdminProduct(base: Product, override: ProductOverride, now: Date): AdminProduct {
  const { price, regularPrice, originalPrice, sale, available } = toSellable(base, override, now);
  return {
    id: base.id,
    name: base.name,
    basePrice: base.price,
    override,
    current: { price, regularPrice, originalPrice, sale, available },
  };
}
