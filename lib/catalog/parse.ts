/**
 * Rebuilds untrusted JSON field by field: unknown keys disappear and the key
 * order is always the same, so two equal values are equal as JSON text. null =
 * not the right shape. A value of the wrong kind inside the right shape stays
 * wrong (NaN, ""), for the rules to refuse it with their own message.
 */

import type { ShopSettings } from "@/lib/admin/types";
import type { Localized } from "@/lib/products";
import type { CustomsRate, PickupPoint, ProductOverride } from "./types";

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const number = (value: unknown) => (typeof value === "number" ? value : NaN);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const day = (value: unknown) => (value === null ? null : text(value));

function localized(value: unknown): Localized<string> {
  const names = isRecord(value) ? value : {};
  return { fr: text(names.fr), en: text(names.en), he: text(names.he) };
}

/** `saved`: used when the value was saved, or sent by a page opened, before a field existed. */
export function parseOverride(
  input: unknown,
  saved: Pick<ProductOverride, "deliveryAbroad" | "deliveryAbroadUsd" | "customs">,
): ProductOverride | null {
  if (!isRecord(input) || typeof input.available !== "boolean") return null;
  const { price, sale, available } = input;
  const fee = (value: unknown, before: number | null) =>
    value === undefined ? before : value === null ? null : number(value);
  if (sale !== null && !isRecord(sale)) return null;
  return {
    price: price === null ? null : number(price),
    sale: sale && {
      price: number(sale.price),
      startsOn: day(sale.startsOn),
      endsOn: day(sale.endsOn),
    },
    available,
    deliveryAbroad: fee(input.deliveryAbroad, saved.deliveryAbroad),
    deliveryAbroadUsd: fee(input.deliveryAbroadUsd, saved.deliveryAbroadUsd),
    customs: typeof input.customs === "boolean" ? input.customs : saved.customs,
  };
}

function parseCustoms(input: unknown): CustomsRate[] {
  const rows = Array.isArray(input) ? input : [null];
  return rows
    .map((row) => ({ country: text(row?.country), duty: number(row?.duty), vat: number(row?.vat) }))
    .sort((a, b) => (a.country < b.country ? -1 : 1));
}

/** `customs`: used like `saved` above. */
export function parseSettings(input: unknown, customs: CustomsRate[]): ShopSettings | null {
  if (!isRecord(input)) return null;
  const { delivery, pickupPoints, orderCopyEmail, banner } = input;
  if (!isRecord(delivery) || !Array.isArray(pickupPoints) || !isRecord(banner)) return null;
  if (typeof banner.enabled !== "boolean") return null;
  const points: PickupPoint[] = [];
  for (const point of pickupPoints) {
    if (!isRecord(point) || typeof point.active !== "boolean") return null;
    points.push({
      id: text(point.id),
      name: localized(point.name),
      active: point.active,
      address: localized(point.address),
      hours: localized(point.hours),
      instructions: localized(point.instructions),
      phone: text(point.phone),
      contact: text(point.contact),
    });
  }
  return {
    delivery: { israel: number(delivery.israel), international: number(delivery.international) },
    customs: input.customs === undefined ? customs : parseCustoms(input.customs),
    pickupPoints: points,
    orderCopyEmail: orderCopyEmail === null ? null : text(orderCopyEmail),
    banner: { enabled: banner.enabled, text: localized(banner.text) },
    // Never on by accident: saved before the switch existed, or not a clear yes.
    tipsEmail: input.tipsEmail === true,
    reviewEmail: input.reviewEmail === true,
  };
}
