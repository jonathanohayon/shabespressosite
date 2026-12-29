/** Rules shared by the real admin and the made-up one. Pure. */

import { LOCALES } from "@/config/locales";
import { isCustomsRate } from "@/lib/catalog/customs";
import { MAX_PRICE, toSellable } from "@/lib/catalog/pricing";
import type { PickupPoint, ProductOverride } from "@/lib/catalog/types";
import type { Localized, Product } from "@/lib/products";
import type { AdminProduct, AuditEntry, SettingsSaveError, ShopSettings } from "./types";

const MAX_CITIES = 50;
const MAX_NAME = 60;
const MAX_DETAIL = 500;
const MAX_BANNER = 300;
const MAX_EMAIL = 254;
const PHONE = /^\+?[\d\s().-]{6,30}$/;
const CITY_ID = /^[\w-]{1,80}$/;
const EMAIL = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;

/** `before` = what is saved now. A saved city can be switched off, never removed: orders name it. */
export function settingsErrors(next: ShopSettings, before: ShopSettings): SettingsSaveError[] {
  const { delivery, customs, pickupPoints, orderCopyEmail, banner } = next;
  const errors: SettingsSaveError[] = [];
  const isFee = (fee: number) => Number.isInteger(fee) && fee >= 0 && fee <= MAX_PRICE;
  const inAll = (texts: Localized<string>, max: number) =>
    LOCALES.every((l) => texts[l].trim() && texts[l].length <= max);

  if (!isFee(delivery.israel) || !isFee(delivery.international)) errors.push("invalid_delivery_fee");
  if (!customs.every(isCustomsRate) || new Set(customs.map((r) => r.country)).size !== customs.length) errors.push("invalid_customs");
  const inAllOrNone = (texts: Localized<string>) =>
    LOCALES.every((l) => !texts[l]) || inAll(texts, MAX_DETAIL);
  const isPoint = (p: PickupPoint) =>
    CITY_ID.test(p.id) &&
    inAll(p.name, MAX_NAME) &&
    [p.address, p.hours, p.instructions].every(inAllOrNone) &&
    (p.phone === "" || PHONE.test(p.phone)) &&
    p.contact.length <= MAX_NAME;
  const ids = new Set(pickupPoints.map((p) => p.id));
  // Buyers choose by name.
  const offered = pickupPoints.filter((p) => p.active);
  const sameName = LOCALES.some(
    (l) => new Set(offered.map((p) => p.name[l].trim().toLowerCase())).size !== offered.length,
  );
  if (
    pickupPoints.length > MAX_CITIES ||
    ids.size !== pickupPoints.length ||
    sameName ||
    !pickupPoints.every(isPoint) ||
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
