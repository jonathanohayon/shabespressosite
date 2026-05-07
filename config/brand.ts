/**
 * Brand identity and site-wide constants.
 * One source of truth for name, logo, contact, and the asset host used by email.
 */

export const BRAND = {
  name: "Shabespresso",
  parentBrand: "Aromesso",
  city: "Jerusalem",
  cityFr: "Jérusalem",
  cityHe: "ירושלים",
  logoPath: "/logo.png",
} as const;

export const ASSET_BASE_URL =
  process.env.EMAIL_ASSETS_BASE_URL || "https://shabespresso-2026.vercel.app";

export const SITE_BASE_URL =
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

export const EMAIL_FROM =
  process.env.EMAIL_FROM || `${BRAND.name} <onboarding@resend.dev>`;
