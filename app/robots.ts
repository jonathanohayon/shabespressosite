import type { MetadataRoute } from "next";
import { SITE_BASE_URL } from "@/config/brand";
import { LOCALES } from "@/config/locales";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", ...LOCALES.flatMap((l) => [`/${l}/cart`, `/${l}/success`])],
    },
    sitemap: `${SITE_BASE_URL}/sitemap.xml`,
  };
}
