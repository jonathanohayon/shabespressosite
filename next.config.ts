import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/**
 * Files in public/ keep their name when their content changes, so never
 * `immutable`: fresh for a day, then served stale for up to a week while the
 * browser fetches the new version in the background.
 */
const PUBLIC_MEDIA_CACHE = "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source:
          "/:file((?!api/|_next/).*\\.(?:jpg|jpeg|png|webp|avif|gif|svg|mp4|webm|woff|woff2|ttf|otf))",
        headers: [{ key: "Cache-Control", value: PUBLIC_MEDIA_CACHE }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
