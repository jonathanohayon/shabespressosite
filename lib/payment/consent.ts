import { CONSENT_WORDINGS, type ConsentVersion } from "@/config/marketing-consent";

/** `version` null = the box was not shown, or we cannot tell what was shown. */
export type Consent =
  | { accepted: boolean; version: ConsentVersion }
  | { accepted: false; version: null };

const NONE: Consent = { accepted: false, version: null };

/**
 * Only a clear yes to a wording we know is a yes. Anything else is a no, and
 * never a reason to refuse the sale.
 */
export function parseConsent(input: unknown): Consent {
  if (typeof input !== "object" || input === null) return NONE;
  const { accepted, version } = input as { accepted?: unknown; version?: unknown };
  if (typeof version !== "string" || !Object.hasOwn(CONSENT_WORDINGS, version)) return NONE;
  return { accepted: accepted === true, version: version as ConsentVersion };
}
