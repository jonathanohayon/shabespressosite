/**
 * The only source of effective prices for pages, JSON-LD, the cart and payment.
 * Contract stage: no storage yet, so it answers with the seed and
 * `config/shipping.ts`. The signatures stay when the database arrives. With no
 * database to reach (a build, an outage) it keeps answering with these same
 * values and never throws; checkout is what closes during an outage.
 */
import "server-only";

import {
  HOME_DELIVERY_COST_IL,
  HOME_DELIVERY_COST_INTL,
  PICKUP_CITIES,
} from "@/config/shipping";
import { pickupCityLabel } from "@/lib/cities";
import { products } from "@/lib/products";
import { toSellable } from "./pricing";
import { seedOverride } from "./seed";
import type { PublicCatalog, SellableProduct } from "./types";

export async function listCatalog(now = new Date()): Promise<SellableProduct[]> {
  return products.map((product) => toSellable(product, seedOverride(product.id), now));
}

/** By slug, for product pages. */
export async function getSellableProduct(
  slug: string,
  now = new Date(),
): Promise<SellableProduct | null> {
  return (await listCatalog(now)).find((product) => product.slug === slug) ?? null;
}

export async function getPublicCatalog(now = new Date()): Promise<PublicCatalog> {
  return {
    currency: "ILS",
    products: (await listCatalog(now)).map(
      ({ id, slug, name, price, regularPrice, originalPrice, sale, available }) => ({
        id, slug, name, price, regularPrice, originalPrice, sale, available,
      }),
    ),
    delivery: { israel: HOME_DELIVERY_COST_IL, international: HOME_DELIVERY_COST_INTL },
    pickupPoints: PICKUP_CITIES.map((city) => ({
      id: city,
      name: {
        fr: pickupCityLabel(city, "fr"),
        en: pickupCityLabel(city, "en"),
        he: pickupCityLabel(city, "he"),
      },
    })),
    banner: null,
  };
}
