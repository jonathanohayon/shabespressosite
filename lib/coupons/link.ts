/** A link to a machine that brings its promo code along, up to the cart. Browser-safe. */

import type { Locale } from "@/config/locales";

const PARAM = "coupon";
const KEY = "shabespresso-coupon-v1";

/** `origin`: the public address of the shop, no trailing slash. */
export const couponLink = (origin: string, locale: Locale, slug: string, code: string): string =>
  `${origin}/${locale}/products/${slug}?${PARAM}=${encodeURIComponent(code)}`;

/** `search`: "?coupon=…" */
export const codeInLink = (search: string): string | null => new URLSearchParams(search).get(PARAM)?.trim().slice(0, 40) || null;

/** The code the cart applies by itself on arrival. The server still decides whether it counts. */
export function savedCode(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    // Storage can be blocked: the buyer can still type the code.
    return null;
  }
}

export function saveCode(code: string): void {
  try {
    window.localStorage.setItem(KEY, code);
  } catch {}
}

export function forgetCode(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
}
