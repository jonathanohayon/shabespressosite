/**
 * Search-engine helpers. Server only (they need the public URL of the shop).
 * Paths never carry the locale: "" is home, "/faq", "/products/<slug>".
 */

import type { Metadata } from "next";
import { BRAND, SITE_BASE_URL } from "@/config/brand";
import { DEFAULT_LOCALE, LOCALES, pickLocale, type Locale } from "@/config/locales";

const OG_LOCALE: Record<Locale, string> = {
  fr: "fr_FR",
  en: "en_US",
  he: "he_IL",
};

const VIDEO_FILE = /\.(mp4|webm|mov)$/i;

export function localizedUrl(locale: string, path: string): string {
  return `${SITE_BASE_URL}/${locale}${path}`;
}

/** hreflang map: every locale, plus x-default on the default locale. */
export function languageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(LOCALES.map((l) => [l, localizedUrl(l, path)])),
    "x-default": localizedUrl(DEFAULT_LOCALE, path),
  };
}

/** Accepts a path in public/ or an absolute URL. */
function assetUrl(src: string): string {
  return new URL(src, SITE_BASE_URL).toString();
}

export function pageMetadata({
  locale,
  path,
  title,
  description,
  image,
}: {
  locale: string;
  path: string;
  title: string;
  description: string;
  image?: string;
}): Metadata {
  const current = pickLocale(locale);
  const url = localizedUrl(current, path);
  return {
    title,
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      siteName: BRAND.name,
      title,
      description,
      url,
      locale: OG_LOCALE[current],
      alternateLocale: LOCALES.filter((l) => l !== current).map((l) => OG_LOCALE[l]),
      images: [assetUrl(image ?? BRAND.logoPath)],
    },
  };
}

/** No rating or review, and no stock level: only that a machine is off sale. */
export function productJsonLd({
  locale,
  slug,
  name,
  description,
  images,
  price,
  available = true,
}: {
  locale: string;
  slug: string;
  name: string;
  description: string;
  images: string[];
  price: number;
  available?: boolean;
}): object {
  const url = localizedUrl(pickLocale(locale), `/products/${slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    // Product galleries also hold videos, which are not valid here.
    image: images.filter((src) => !VIDEO_FILE.test(src)).map(assetUrl),
    url,
    offers: {
      "@type": "Offer",
      url,
      price,
      priceCurrency: "ILS",
      ...(available ? {} : { availability: "https://schema.org/OutOfStock" }),
    },
  };
}
