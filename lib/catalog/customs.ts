/** What the buyer pays, at the order, for the customs of their country. Pure and browser-safe. */

import type { CustomsRate, PublicCatalog, WholeShekels } from "./types";

type Amounts = { shippingCost: number; total: number; customs?: number };

/**
 * Duty on the machines it is due for and on their delivery, then the country's own VAT on all of
 * that. Rounded up to a whole shekel. `shares`: what a coupon took off each product, in
 * hundredths. 0 = no such machine. Ask `customsUnknown` first.
 */
export function customsFee(
  country: string,
  lines: { id: string; price: number; quantity: number }[],
  { shares = {}, shippingCost }: { shares?: Record<string, number>; shippingCost: number },
  { customs, products }: Pick<PublicCatalog, "customs" | "products">,
): WholeShekels {
  const rate = customs.find((r) => r.country === country);
  const due = lines.filter(({ id }) => products.find((p) => p.id === id)?.customs);
  if (country === "IL" || !rate || !due.length) return 0;
  const goods = due.reduce((sum, { id, price, quantity }) => sum + price * quantity * 100 - (shares[id] ?? 0), 0);
  const hundredths = goods + shippingCost * 100;
  // In whole numbers: rates have two decimals at most.
  const factor = (10_000 + Math.round(rate.duty * 100)) * (10_000 + Math.round(rate.vat * 100)) - 100_000_000;
  return Math.ceil((hundredths * factor) / 100_000_000 / 100);
}

/** Customs are due, and the shop does not know how much: it would pay them itself, so there is no order. */
export const customsUnknown = (
  country: string,
  lines: { id: string }[],
  { customs, products }: Pick<PublicCatalog, "customs" | "products">,
): boolean =>
  country !== "IL" && !customs.some((r) => r.country === country) && lines.some(({ id }) => products.find((p) => p.id === id)?.customs);

/** The delivery an order is charged includes the customs; `customs` says how much of it they are. */
export const addCustoms = <T extends Amounts>(amounts: T, customs: number): T =>
  customs ? { ...amounts, shippingCost: amounts.shippingCost + customs, total: amounts.total + customs, customs } : amounts;

export const MAX_RATE = 100;

export const isCustomsRate = ({ country, duty, vat }: CustomsRate): boolean =>
  /^[A-Z]{2}$/.test(country) && country !== "IL" &&
  [duty, vat].every((n) => n >= 0 && n <= MAX_RATE && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6);
