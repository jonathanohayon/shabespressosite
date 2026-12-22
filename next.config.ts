import { readdirSync } from "node:fs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { legacyRedirects } from "./config/legacy-redirects";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/**
 * Files in public/ keep their name when their content changes, so never
 * `immutable`: fresh for a day, then served stale for up to a week while the
 * browser fetches the new version in the background.
 */
const PUBLIC_MEDIA_CACHE = "public, max-age=86400, stale-while-revalidate=604800";

const MEDIA_FILE = /\.(jpe?g|png|webp|avif|gif|svg|mp4|webm|woff2?|ttf|otf)$/i;

/**
 * One rule per existing file rather than a pattern: a pattern would also
 * apply to the 404 page of a missing file, and browsers would keep that 404.
 */
function publicMediaPaths(): string[] {
  return readdirSync("public", { recursive: true, encoding: "utf8" })
    .filter((file) => MEDIA_FILE.test(file))
    // Escape the characters that are special in a `source`.
    .map((file) => `/${encodeURI(file).replace(/[(){}:*+?]/g, "\\$&")}`);
}

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        // The Baryton was sold as "Platinium" until December 2026.
        source: "/:locale(fr|en|he)/products/platinium-shabespresso",
        destination: "/:locale/products/baryton-shabespresso",
        permanent: true,
      },
      { source: "/platinium.jpg", destination: "/baryton.jpg", permanent: true },
      ...legacyRedirects,
    ];
  },
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      ...publicMediaPaths().map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: PUBLIC_MEDIA_CACHE }],
      })),
    ];
  },
};

export default withNextIntl(nextConfig);
