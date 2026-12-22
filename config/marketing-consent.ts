/**
 * The unticked box at checkout that asks to send marketing e-mails. Browser-safe.
 *
 * An order stores the version the buyer saw, so a published version is evidence:
 * never edit or remove one. To change the wording, add a version and make it
 * the current one.
 */

import type { Locale } from "./locales";

export const CONSENT_WORDINGS = {
  "2026-12-22": {
    fr: "J’accepte de recevoir par e-mail les conseils et les offres de Shabespresso. Je peux me désinscrire à tout moment.",
    en: "I agree to receive tips and offers from Shabespresso by e-mail. I can unsubscribe at any time.",
    he: "אני מאשר/ת לקבל מ-Shabespresso טיפים ומבצעים בדוא״ל. אפשר לבטל את ההרשמה בכל עת.",
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type ConsentVersion = keyof typeof CONSENT_WORDINGS;

/** The one to show, in the page's language: `CONSENT_WORDINGS[CONSENT_VERSION][locale]`. */
export const CONSENT_VERSION: ConsentVersion = "2026-12-22";
