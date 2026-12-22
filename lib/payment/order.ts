/**
 * Turns an untrusted checkout request into a server-priced order.
 * Pure: no network, no environment. Prices, fees and cities come from the
 * catalogue. A price in the request is never read; the total the buyer saw is
 * only compared.
 */

import { LOCALES, type Locale } from "@/config/locales";
import { PICKUP_COST } from "@/config/shipping";
import { homeDeliveryFee } from "@/lib/catalog/pricing";
import type { PublicCatalog } from "@/lib/catalog/types";
import { findCountry } from "@/lib/countries";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import { currencyOf } from "@/config/currencies";
import { inForeign, type ForeignAmounts, type Rates } from "@/lib/exchange-rate";
import type { CreatePaymentError } from "./checkout-contract";

export type OrderDraft = {
  locale: Locale;
  items: CartLine[];
  shipping: ShippingChoice;
  customer: Customer;
  /** Shekels. */
  subtotal: number;
  total: number;
  /** Set when PayPal is to be paid in dollars or euros. The shekels above stay the order's value. */
  foreign?: ForeignAmounts | null;
};

/** `paidWith`: how it was paid, for the invoice. */
export type Order = OrderDraft & { id: string; paidWith?: "hyp" | "paypal" | null };

export type DraftResult =
  | { ok: true; draft: OrderDraft }
  | { ok: false; problem: Exclude<CreatePaymentError, { error: "payment_unavailable" | "already_paid" }> };

/** What was, or will be, charged in dollars or euros. A card payment is always in shekels. */
export const foreignOf = ({ foreign, paidWith }: Pick<Order, "foreign" | "paidWith">): ForeignAmounts | null =>
  paidWith === "hyp" ? null : (foreign ?? null);

export const MAX_QUANTITY = 99;

const MAX_LENGTH = {
  firstName: 60,
  lastName: 60,
  email: 254,
  phone: 30,
  address: 200,
  city: 100,
  zip: 20,
} as const;

// The cart form's shape, minus characters that mean something in a mail header.
const EMAIL_RE = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]+$/;
const CONTROL_RE = /\p{Cc}/u;

export const toAgorot = (shekels: number): number => Math.round(shekels * 100);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseItems(input: unknown, products: PublicCatalog["products"]): CartLine[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > products.length) {
    return null;
  }
  const seen = new Set<string>();
  const lines: CartLine[] = [];
  for (const item of input) {
    if (!isRecord(item)) return null;
    const { id, quantity } = item;
    if (typeof quantity !== "number" || !Number.isInteger(quantity)) return null;
    if (quantity < 1 || quantity > MAX_QUANTITY) return null;
    const product = products.find((p) => p.id === id);
    if (!product || seen.has(product.id)) return null;
    seen.add(product.id);
    lines.push({
      product: { id: product.id, name: product.name, price: product.price },
      quantity,
    });
  }
  return lines;
}

/** Country lives in the shipping choice only; pickup exists in Israel only. */
function parseShipping(
  input: unknown,
  items: CartLine[],
  catalog: PublicCatalog,
): { shipping: ShippingChoice; country: string } | null {
  if (!isRecord(input)) return null;
  if (input.method === "pickup") {
    const city = catalog.pickupPoints.find((p) => p.id === input.city)?.id;
    if (!city) return null;
    return {
      shipping: { method: "pickup", pickupCity: city, cost: PICKUP_COST },
      country: "IL",
    };
  }
  if (input.method === "home") {
    if (typeof input.country !== "string") return null;
    const country = findCountry(input.country);
    if (!country) return null;
    const lines = items.map(({ product, quantity }) => ({ id: product.id, quantity }));
    return {
      shipping: { method: "home", cost: homeDeliveryFee(country.code, lines, catalog) },
      country: country.code,
    };
  }
  return null;
}

/** Trimmed text, "" when absent, null when the value is not acceptable. */
function text(input: Record<string, unknown>, field: keyof typeof MAX_LENGTH) {
  const value = input[field];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > MAX_LENGTH[field] || CONTROL_RE.test(trimmed)) return null;
  return trimmed;
}

function parseCustomer(input: unknown, country: string): Customer | null {
  if (!isRecord(input)) return null;
  const firstName = text(input, "firstName");
  const lastName = text(input, "lastName");
  const email = text(input, "email");
  const phone = text(input, "phone");
  const address = text(input, "address");
  const city = text(input, "city");
  const zip = text(input, "zip");
  if (!firstName || !lastName || !email || !phone || !address || !city) return null;
  if (!EMAIL_RE.test(email)) return null;
  if (zip === null || (country !== "IL" && !zip)) return null;
  return {
    firstName,
    lastName,
    email,
    phone,
    address,
    city,
    country,
    ...(zip ? { zip } : {}),
  };
}

/**
 * `rates`: null = no price in that money now. A buyer who saw one is then shown the
 * shekels. The delivery country decides the money, whatever the page asked for.
 */
export function buildOrderDraft(input: unknown, catalog: PublicCatalog, rates: Rates = { USD: null, EUR: null }): DraftResult {
  if (!isRecord(input)) return { ok: false, problem: { error: "invalid_request" } };
  const locale = LOCALES.find((l) => l === input.locale);
  if (!locale) return { ok: false, problem: { error: "invalid_request" } };
  const { expectedTotal, currency = "ILS" } = input;
  if (currency !== "ILS" && currency !== "USD" && currency !== "EUR") return { ok: false, problem: { error: "invalid_request" } };
  if (expectedTotal !== undefined && typeof expectedTotal !== "number") {
    return { ok: false, problem: { error: "invalid_request" } };
  }

  const items = parseItems(input.items, catalog.products);
  if (!items) return { ok: false, problem: { error: "invalid_items" } };

  const delivery = parseShipping(input.shipping, items, catalog);
  if (!delivery) return { ok: false, problem: { error: "invalid_shipping" } };

  const customer = parseCustomer(input.customer, delivery.country);
  if (!customer) return { ok: false, problem: { error: "invalid_customer" } };

  const offSale = catalog.products.filter((p) => !p.available).map((p) => p.id);
  const productIds = items.map(({ product }) => product.id).filter((id) => offSale.includes(id));
  if (productIds.length) return { ok: false, problem: { error: "unavailable", productIds } };

  // Summed in agorot so that a future non-integer price cannot drift.
  const subtotal = items.reduce(
    (sum, { product, quantity }) => sum + toAgorot(product.price) * quantity,
    0,
  );
  const total = subtotal + toAgorot(delivery.shipping.cost);
  const local = currencyOf(delivery.country);
  const rate = local === "ILS" ? null : rates[local];
  const foreign: ForeignAmounts | null =
    currency !== "ILS" && local !== "ILS" && rate
      ? {
          currency: local,
          ...inForeign(items.map(({ product, quantity }) => ({ ...product, quantity })), delivery.shipping.cost, rate),
          rate: rate.tenThousandths / 10_000,
          rateDate: rate.publishedAt.toISOString(),
        }
      : null;
  if (foreign && (currency !== foreign.currency || (expectedTotal !== undefined && expectedTotal !== foreign.total))) {
    return { ok: false, problem: { error: "price_changed", amount: foreign.total, currency: foreign.currency } };
  }
  if (!foreign && (currency !== "ILS" || (expectedTotal !== undefined && toAgorot(expectedTotal) !== total))) {
    return { ok: false, problem: { error: "price_changed", amount: total / 100 } };
  }
  return {
    ok: true,
    draft: {
      locale,
      items,
      shipping: delivery.shipping,
      customer,
      subtotal: subtotal / 100,
      total: total / 100,
      foreign,
    },
  };
}
