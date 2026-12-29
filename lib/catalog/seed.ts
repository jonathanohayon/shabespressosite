/**
 * What the catalogue tables start with, so that the first day with a database
 * shows exactly the prices of `lib/products.ts`. A product not listed here
 * starts without an override.
 */

import { NO_OVERRIDE } from "./pricing";
import type { ProductOverride } from "./types";

const SEED: Record<string, ProductOverride> = {
  // Baryton: ₪2,400 on sale at ₪1,920, no end date. Heavier to send abroad.
  "platinium-shabespresso": {
    price: 2400,
    sale: { price: 1920, startsOn: null, endsOn: null },
    available: true,
    deliveryAbroad: 500,
    deliveryAbroadUsd: 99,
    customs: true,
  },
};

export const seedOverride = (productId: string): ProductOverride => SEED[productId] ?? NO_OVERRIDE;
