/**
 * The only source of effective prices for pages, JSON-LD, the cart and payment.
 * Pages never fail for want of a database: they fall back to the values in the
 * code. Checkout does not: it uses `getCheckoutCatalog`, which throws.
 */
import "server-only";

import { cache } from "react";
import type { Locale } from "@/config/locales";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import type { Rates } from "@/lib/exchange-rate";
import { getDisplayRates, payableRates } from "@/lib/orders/rates";
import { paypalClientId } from "@/lib/paypal";
import { baseShop, sellableProducts, toPublicCatalog, type Shop } from "./base";
import { loadShop } from "./store";
import type { PickupPoint, PublicCatalog, SellableProduct } from "./types";

/** A build has no database to wait for. */
const noDatabase = () => !process.env.DATABASE_URL || process.env.NEXT_PHASE === "phase-production-build";

/** Once per page render, however many components ask. */
const shopForPages = cache(async (): Promise<Shop> => {
  if (noDatabase()) return baseShop();
  try {
    return await loadShop();
  } catch (error) {
    // The code only: a message can carry the host and the user name.
    const { name, code } = error as { name?: string; code?: string };
    console.error("[catalog] database down, showing the prices in the code", { name, code });
    return baseShop();
  }
});

export async function listCatalog(now = new Date()): Promise<SellableProduct[]> {
  return sellableProducts(await shopForPages(), now);
}

/** By slug, for product pages. */
export async function getSellableProduct(
  slug: string,
  now = new Date(),
): Promise<SellableProduct | null> {
  return (await listCatalog(now)).find((product) => product.slug === slug) ?? null;
}

export async function getPublicCatalog(now = new Date()): Promise<PublicCatalog> {
  const clientId = ONLINE_PAYMENT_OPEN ? paypalClientId() : null;
  const none: Rates = { USD: null, EUR: null };
  const [shop, shown] = await Promise.all([
    shopForPages(),
    noDatabase() ? none : getDisplayRates(now).catch(() => none),
  ]);
  const publicRates = ({ USD, EUR }: Rates) => ({
    USD: USD && { tenThousandths: USD.tenThousandths },
    EUR: EUR && { tenThousandths: EUR.tenThousandths },
  });
  return {
    ...toPublicCatalog(shop, now),
    paypalClientId: clientId,
    displayRates: publicRates(shown),
    // Only PayPal takes dollars and euros.
    rates: publicRates(clientId ? payableRates(shown) : none),
  };
}

/** What an order is priced from. Throws when the database is down. */
export async function getCheckoutCatalog(now = new Date()): Promise<PublicCatalog> {
  return toPublicCatalog(await loadShop(), now);
}

/** Where the shop's copies go; null = none. Throws when the database is down. */
export async function getOrderCopyEmail(): Promise<string | null> {
  return (await loadShop()).settings.orderCopyEmail;
}

/** Where an order is picked up, even if the city is no longer offered. Never throws. */
export async function getPickupPoint(id: string): Promise<PickupPoint | null> {
  const { settings } = await shopForPages();
  return settings.pickupPoints.find((p) => p.id === id) ?? null;
}

/** The city's name in the buyer's language. Never throws. */
export async function pickupCityName(id: string, locale: Locale): Promise<string> {
  return (await getPickupPoint(id))?.name[locale] || id;
}
