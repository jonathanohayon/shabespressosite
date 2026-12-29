import type { CustomsRate } from "@/lib/catalog/types";

/*
 * The rates to begin with; the owner changes them in the admin. The shop pays the customs to the
 * post, so the buyer pays them at the order, in every country.
 */

/**
 * Tariff heading 8210.00 (manual kitchen appliance of at most 10 kg), without proof of origin,
 * checked on 29/12/2026:
 * - EU and UK duty: trade-tariff.service.gov.uk (/xi for the EU); EU VAT: europa.eu "VAT rules and rates".
 * - Switzerland: bazg.admin.ch, no duty on industrial goods since 2024.
 */
const EU_DUTY = 2.7;
const EU_VAT = {
  AT: 20, BE: 21, BG: 20, CY: 19, CZ: 21, DE: 19, DK: 25, EE: 24, ES: 21, FI: 25.5, FR: 20, GR: 24, HR: 25, HU: 27,
  IE: 23, IT: 22, LT: 21, LU: 17, LV: 21, MT: 18, NL: 21, PL: 23, PT: 23, RO: 21, SE: 25, SI: 22, SK: 23,
};

export const CUSTOMS_RATES: CustomsRate[] = [
  ...Object.entries(EU_VAT).map(([country, vat]) => ({ country, duty: EU_DUTY, vat })),
  { country: "GB", duty: 2, vat: 20 },
  { country: "CH", duty: 0, vat: 8.1 },
].sort((a, b) => (a.country < b.country ? -1 : 1));

/**
 * The best figures found for a machine made in China, NOT all confirmed by an official source:
 * US 3.7 % + 25 % + 12.5 % (Section 301); Canada no duty, the highest GST/HST; Australia 5 % and GST.
 */
export const UNCONFIRMED_RATES: CustomsRate[] = [
  { country: "AU", duty: 5, vat: 10 },
  { country: "CA", duty: 0, vat: 15 },
  { country: "US", duty: 41.2, vat: 0 },
];
