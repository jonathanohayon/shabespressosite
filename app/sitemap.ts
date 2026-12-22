import type { MetadataRoute } from "next";
import { LOCALES } from "@/config/locales";
import { products } from "@/lib/products";
import { languageAlternates, localizedUrl } from "@/lib/seo";

const PATHS = [
  "",
  "/products",
  ...products.map((p) => `/products/${p.slug}`),
  "/shipping-returns",
  "/faq",
  "/certificates",
  "/contact",
  "/about",
  "/privacy",
];

// No lastModified: we do not track when a page changed.
export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: localizedUrl(locale, path),
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
