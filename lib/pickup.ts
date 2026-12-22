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

/** For a paid order: the server gives the city's name, in the language of the order. */
export const pointNamed = (points: PublicPickupPoint[], name?: string) =>
  name ? points.find((p) => LOCALES.some((l) => p.name[l] === name)) : undefined;
