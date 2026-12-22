/**
 * Brand identity and site-wide constants.
 * One source of truth for name, logo, contact, and the asset host used by email.
 *
 * Server only: a browser never receives RAILWAY_PUBLIC_DOMAIN, so importing
 * this file from a client component could throw there.
 */

export const BRAND = {
  name: "Shabespresso",
  parentBrand: "Aromesso",
  city: "Jerusalem",
  cityFr: "Jérusalem",
  cityHe: "ירושלים",
  logoPath: "/logo.png",
} as const;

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
