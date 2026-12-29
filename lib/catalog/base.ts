/** The shop as the code defines it, before any change made in the admin. Pure. */

import {
  HOME_DELIVERY_COST_IL,
  HOME_DELIVERY_COST_INTL,
  PICKUP_CITIES,
} from "@/config/shipping";
import type { ShopSettings } from "@/lib/admin/types";
import { CUSTOMS_RATES, UNCONFIRMED_RATES } from "@/config/customs";
import { pickupCityLabel } from "@/lib/cities";
import { products } from "@/lib/products";
import { toSellable } from "./pricing";
import { seedOverride } from "./seed";
import type { ProductOverride, PublicCatalog, SellableProduct } from "./types";

/** Everything the admin can change. A product missing from `overrides` was never changed. */
export type Shop = { overrides: Map<string, ProductOverride>; settings: ShopSettings; /** As in `toSellable`. */ dollar?: number };

const EMPTY = { fr: "", en: "", he: "" };

/**
 * Never fill these in here: they name real people, and this repository is
 * public. They are typed in the admin settings.
 */
export const NO_PICKUP_DETAILS = {
  address: EMPTY,
  hours: EMPTY,
  instructions: EMPTY,
  phone: "",
  contact: "",
};

export function baseShop(orderCopyEmail: string | null = null): Shop {
  return {
    overrides: new Map(),
    settings: {
      delivery: { israel: HOME_DELIVERY_COST_IL, international: HOME_DELIVERY_COST_INTL },
      customs: [...CUSTOMS_RATES, ...UNCONFIRMED_RATES].sort((a, b) => (a.country < b.country ? -1 : 1)),
      pickupPoints: PICKUP_CITIES.map((id) => ({
        id,
        name: {
          fr: pickupCityLabel(id, "fr"),
          en: pickupCityLabel(id, "en"),
          he: pickupCityLabel(id, "he"),
        },
        active: true,
        ...structuredClone(NO_PICKUP_DETAILS),
      })),
      orderCopyEmail,
      banner: { enabled: false, text: { ...EMPTY } },
      tipsEmail: false,
      reviewEmail: false,
    },
  };
}

export const overrideOf = ({ overrides }: Shop, id: string): ProductOverride =>
  overrides.get(id) ?? seedOverride(id);

export const sellableProducts = (shop: Shop, now: Date): SellableProduct[] =>
  products.map((product) => toSellable(product, overrideOf(shop, product.id), now, shop.dollar));

/** Only what buyers may see: no sale to come, no inactive city, no e-mail address. */
export function toPublicCatalog(shop: Shop, now = new Date()): PublicCatalog {
  const { delivery, customs, pickupPoints, banner } = shop.settings;
  return {
    currency: "ILS",
    products: sellableProducts(shop, now).map(
      ({ id, slug, name, price, regularPrice, originalPrice, sale, available, deliveryAbroad, customs }) => ({
        id, slug, name, price, regularPrice, originalPrice, sale, available, deliveryAbroad, customs,
      }),
    ),
    delivery,
    customs,
    pickupPoints: pickupPoints
      .filter((p) => p.active)
      .map(({ id, name, address, hours, instructions, phone, contact }) => ({
        id, name, address, hours, instructions, phone, contact,
      })),
    banner: banner.enabled ? banner.text : null,
  };
}
