/**
 * Locale registry and per-locale ID maps for external services.
 * The supported-locale list lives in `i18n/routing.ts`; this file is the
 * single place where locales translate to provider-specific magic numbers.
 */

export type Locale = "fr" | "en" | "he";

export const LOCALES: readonly Locale[] = ["fr", "en", "he"] as const;
export const DEFAULT_LOCALE: Locale = "fr";

export const RTL_LOCALES: readonly Locale[] = ["he"] as const;

export function isRtl(locale: string): boolean {
  return (RTL_LOCALES as readonly string[]).includes(locale);
}

export function pickLocale(input: string): Locale {
  return (LOCALES as readonly string[]).includes(input)
    ? (input as Locale)
    : DEFAULT_LOCALE;
}

/**
 * Hyp Pay-Protocol `PageLang` values. The terminal `5603776126` only has ENG
 * and HEB templates, so French falls back to English. Discovered 2026-05-06
 * (cf. shabespressosite-state memory).
 */
export const HYP_PAGE_LANG: Record<Locale, "HEB" | "ENG"> = {
  fr: "ENG",
  en: "ENG",
  he: "HEB",
};

/**
 * Yeshinvoice numeric language IDs. From the official WC plugin source:
 * 139=English, 282=French, 359=Hebrew.
 */
export const YESHINVOICE_LANG_ID: Record<Locale, number> = {
  fr: 282,
  en: 139,
  he: 359,
};
