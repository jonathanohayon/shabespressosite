/**
 * The only source of effective prices for pages, JSON-LD, the cart and payment.
 * Pages never fail for want of a database: they fall back to the values in the
 * code. Checkout does not: it uses `getCheckoutCatalog`, which throws.
 */
import "server-only";

import { cache } from "react";
import type { Locale } from "@/config/locales";
import { baseShop, sellableProducts, toPublicCatalog, type Shop } from "./base";
import { loadShop } from "./store";
import type { PublicCatalog, SellableProduct } from "./types";

/** Once per page render, however many components ask. */
const shopForPages = cache(async (): Promise<Shop> => {
  // A build has no database to wait for.
  if (!process.env.DATABASE_URL || process.env.NEXT_PHASE === "phase-production-build") {
    return baseShop();
  }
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
  return toPublicCatalog(await shopForPages(), now);
}

/** What an order is priced from. Throws when the database is down. */
export async function getCheckoutCatalog(now = new Date()): Promise<PublicCatalog> {
  return toPublicCatalog(await loadShop(), now);
}

/** Where the shop's copies go; null = none. Throws when the database is down. */
export async function getOrderCopyEmail(): Promise<string | null> {
  return (await loadShop()).settings.orderCopyEmail;
}

/** The buyer's name for a pickup city, even one no longer offered. Never throws. */
export async function pickupCityName(id: string, locale: Locale): Promise<string> {
  const { settings } = await shopForPages();
  return settings.pickupPoints.find((p) => p.id === id)?.name[locale] || id;
}
