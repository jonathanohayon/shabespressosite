/**
 * Server-resolved addresses and e-mail sender. A browser never receives
 * RAILWAY_PUBLIC_DOMAIN, so resolving them there would throw: `server-only`
 * makes the build fail if a client component reaches this file.
 * Client components import BRAND from `@/config/identity`.
 */

import "server-only";
import { BRAND } from "./identity";

export { BRAND };

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

/**
 * Public origin of the shop. Railway provides RAILWAY_PUBLIC_DOMAIN (a bare
 * host) at build and at run time, so a deploy works with no variable set.
 */
function resolveSiteBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  if (explicit) return withoutTrailingSlash(explicit);

  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railwayDomain) return withoutTrailingSlash(`https://${railwayDomain}`);

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "NEXT_PUBLIC_BASE_URL is not set: give it the public URL of the shop, e.g. https://shop.example",
    );
  }
  return "http://localhost:3000";
}

/** No trailing slash. */
export const SITE_BASE_URL = resolveSiteBaseUrl();

/** Host of the images in e-mails. No trailing slash. */
export const ASSET_BASE_URL = withoutTrailingSlash(
  process.env.EMAIL_ASSETS_BASE_URL?.trim() || SITE_BASE_URL,
);

export const EMAIL_FROM =
  process.env.EMAIL_FROM || `${BRAND.name} <onboarding@resend.dev>`;

/** Resend's test domain delivers to the owner of the Resend account only, not to buyers. */
export const SENDER_IS_TEST = /@([\w-]+\.)*resend\.dev\s*>?\s*$/i.test(EMAIL_FROM);
