/**
 * Turns an untrusted checkout request into a server-priced order.
 * Pure: no network, no environment. Prices, fees and cities come from the
 * catalogue. A price in the request is never read; the total the buyer saw is
 * only compared.
 */

import { LOCALES, type Locale } from "@/config/locales";
import { PICKUP_COST } from "@/config/shipping";
import { addCustoms, customsFee, customsUnknown } from "@/lib/catalog/customs";
import { accessoriesOnly, homeDeliveryFee } from "@/lib/catalog/pricing";
import type { PublicCatalog } from "@/lib/catalog/types";
import { findCountry } from "@/lib/countries";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import { payableAbroad, type ForeignCurrency } from "@/config/currencies";
import { inForeign, toForeign, type ForeignAmounts, type Rates } from "@/lib/exchange-rate";
import { applyCoupon } from "@/lib/coupons/discount";
import type { Coupon, CouponRefusal, OrderCoupon } from "@/lib/coupons/types";
import type { CreatePaymentError } from "./checkout-contract";
import { productName } from "@/lib/products";
import { isIsraeliPhone } from "@/lib/phone";

export type OrderDraft = {
  locale: Locale;
  items: CartLine[];
  shipping: ShippingChoice;
  customer: Customer;
  /** Shekels, before the coupon. total = subtotal - coupon.discount + shipping.cost. */
  subtotal: number;
  total: number;
  /** Set when PayPal is to be paid in dollars or euros. The shekels above stay the order's value. */
  foreign?: ForeignAmounts | null;
  coupon?: OrderCoupon | null;
};

export type InvoiceIssuer = "hyp" | "yeshinvoice";

export type Order = OrderDraft & {
  id: string;
  /** How it was paid, for the invoice. */
  paidWith?: "hyp" | "paypal" | "free" | null;
  /** Hyp's or PayPal's number of the payment. */
  transactionId?: string | null;
  /** "hyp": the card's payment page was opened with an invoice by Hyp. See `issuerOf`. */
  invoiceBy?: InvoiceIssuer | null;
  /** When it was given to the carrier, or was ready at the pickup point. */
  handedAt?: Date | null;
  /** The carrier's number, or the address of its tracking page. */
  tracking?: string | null;
};

export type DraftResult =
  | { ok: true; draft: OrderDraft }
  | { ok: false; problem: Exclude<CreatePaymentError, { error: "payment_unavailable" | "already_paid" | "too_many_tries" | "nothing_to_pay" }> };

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

export function parseItems(input: unknown, products: PublicCatalog["products"]): CartLine[] | null {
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
    if (accessoriesOnly(items.map(({ product }) => product))) return null;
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
    if (customsUnknown(country.code, lines, catalog)) return null;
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

/** `address` and `city` are "" for a pickup: the buyer is not asked for them. */
function parseCustomer(input: unknown, { shipping: { method }, country }: { shipping: ShippingChoice; country: string }): Customer | null {
  if (!isRecord(input)) return null;
  const firstName = text(input, "firstName");
  const lastName = text(input, "lastName");
  const email = text(input, "email");
  const phone = text(input, "phone");
  const address = text(input, "address");
  const city = text(input, "city");
  const zip = text(input, "zip");
  if (!firstName || !lastName || !email || !phone || address === null || city === null) return null;
  if (method === "home" && (!address || !city)) return null;
  if (!EMAIL_RE.test(email)) return null;
  // The carrier calls before it comes.
  if (method === "home" && country === "IL" && !isIsraeliPhone(phone)) return null;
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

/** The reason and nothing else: what it comes with may hold more. */
export const couponRefused = (refusal: CouponRefusal): Extract<CreatePaymentError, { error: "coupon_refused" }> =>
  refusal.reason === "minimum_not_reached"
    ? { error: "coupon_refused", reason: refusal.reason, minimum: refusal.minimum }
    : refusal.reason === "quantity_not_reached"
      ? { error: "coupon_refused", reason: refusal.reason, quantity: refusal.quantity, free: refusal.free }
      : { error: "coupon_refused", reason: refusal.reason };

/**
 * `rates`: null = that money cannot be charged now. A buyer who asked for it is then
 * shown the shekels, and so is one whose delivery is in Israel. It is never charged unasked.
 * `coupon`: the caller has checked that it may be used; here, only what it does to this order.
 */
export function buildOrderDraft(
  input: unknown,
  catalog: PublicCatalog,
  rates: Rates = { USD: null, EUR: null },
  coupon: Coupon | null = null,
): DraftResult {
  if (!isRecord(input)) return { ok: false, problem: { error: "invalid_request" } };
  const locale = LOCALES.find((l) => l === input.locale);
  if (!locale) return { ok: false, problem: { error: "invalid_request" } };
  const { expectedTotal, currency = "ILS" } = input;
  if (currency !== "ILS" && currency !== "USD" && currency !== "EUR") return { ok: false, problem: { error: "invalid_request" } };
  if (expectedTotal !== undefined && typeof expectedTotal !== "number") {
    return { ok: false, problem: { error: "invalid_request" } };
  }

  const parsed = parseItems(input.items, catalog.products);
  if (!parsed) return { ok: false, problem: { error: "invalid_items" } };
  // Written once in the buyer's language, for the payment page, the e-mails and the invoice.
  const items = parsed.map((line) => ({ ...line, product: { ...line.product, name: productName(line.product, locale) } }));

  const delivery = parseShipping(input.shipping, items, catalog);
  if (!delivery) return { ok: false, problem: { error: "invalid_shipping" } };

  const customer = parseCustomer(input.customer, delivery);
  if (!customer) return { ok: false, problem: { error: "invalid_customer" } };

  const offSale = catalog.products.filter((p) => !p.available).map((p) => p.id);
  const productIds = items.map(({ product }) => product.id).filter((id) => offSale.includes(id));
  if (productIds.length) return { ok: false, problem: { error: "unavailable", productIds } };

  const lines = items.map(({ product, quantity }) => ({ ...product, quantity }));
  const rate = currency !== "ILS" && payableAbroad(delivery.country) ? rates[currency] : null;
  const dated: { currency: ForeignCurrency; rate: number; rateDate: string } | null = currency !== "ILS" && rate
    ? { currency, rate: rate.tenThousandths / 10_000, rateDate: rate.publishedAt.toISOString() }
    : null;
  let { shipping } = delivery;
  // Summed in agorot so that a future non-integer price cannot drift.
  const subtotal = lines.reduce((sum, { price, quantity }) => sum + toAgorot(price) * quantity, 0);
  let total = subtotal + toAgorot(shipping.cost);
  let foreign: ForeignAmounts | null = dated && rate ? { ...dated, ...inForeign(lines, shipping.cost, rate) } : null;
  let kept: OrderCoupon | null = null;
  if (coupon) {
    const applied = applyCoupon(coupon, lines, shipping.cost);
    if (!applied.ok) return { ok: false, problem: couponRefused(applied) };
    const { discount, shares, shippingWaived, shippingCost } = applied.amounts;
    const { id, code, type, value, freeQuantity } = coupon;
    kept = { id, code, type, value, freeQuantity, discount, shares, shippingWaived };
    if (shipping.method === "home") shipping = { ...shipping, cost: shippingCost };
    total = toAgorot(applied.amounts.total);
    if (dated && rate) {
      const abroad = applyCoupon(coupon, lines, delivery.shipping.cost, rate);
      if (!abroad.ok) return { ok: false, problem: couponRefused(abroad) };
      const { amounts } = abroad;
      foreign = {
        ...dated, unitPrices: amounts.unitPrices, subtotal: amounts.subtotal, discount: amounts.discount,
        shares: amounts.shares, shippingCost: amounts.shippingCost, total: amounts.total,
      };
    }
  }
  if (shipping.method === "home") {
    const customs = customsFee(delivery.country, lines, { shares: kept?.shares, shippingCost: shipping.cost }, catalog);
    if (customs) {
      shipping = { ...shipping, cost: shipping.cost + customs, customs };
      total += toAgorot(customs);
      if (foreign && rate) foreign = addCustoms(foreign, toForeign(customs, rate));
    }
  }
  if (foreign && expectedTotal !== undefined && expectedTotal !== foreign.total) {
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
      shipping,
      customer,
      subtotal: subtotal / 100,
      total: total / 100,
      foreign,
      coupon: kept,
    },
  };
}
