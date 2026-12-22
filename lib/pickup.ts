/** What the shop has said about its pickup points. Browser-safe. */

import { LOCALES } from "@/config/locales";
import type { PickupPoint, PublicCatalog } from "@/lib/catalog/types";

export type PublicPickupPoint = PublicCatalog["pickupPoints"][number];

const TEXTS = ["address", "hours", "instructions"] as const;

export const hasDetails = (point: PublicPickupPoint): boolean =>
  TEXTS.some((field) => LOCALES.some((l) => point[field][l].trim())) ||
  Boolean(point.phone.trim() || point.contact.trim());

/** A text started in one language must be filled in all of them. */
export const hasPartialText = (point: PickupPoint): boolean =>
  TEXTS.some((field) => {
    const filled = LOCALES.filter((l) => point[field][l].trim()).length;
    return filled > 0 && filled < LOCALES.length;
  });

/**
 * By id only: a point no longer offered is not in the list, and another one may
 * have taken its name. No details are better than another point's address.
 */
export const pointById = (points: PublicPickupPoint[], id?: string) => points.find((p) => p.id === id);
