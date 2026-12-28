/**
 * Yeshinvoice (יש חשבונית) — auto-emit a tax invoice/receipt by email
 * after a paid order. Endpoint, magic IDs and per-locale lang map live in
 * `config/payment.ts` + `config/locales.ts`.
 *
 * In shekels: POST `YESHINVOICE_BASE_URL` (defaults to /api/v1/wcOrder), keys in the body.
 * In dollars or euros: POST `YESHINVOICE_DOCUMENT_URL`, keys in the Authorization header.
 */

import { BRAND } from "@/config/brand";
import { YESHINVOICE_LANG_ID } from "@/config/locales";
import {
  INVOICE_DEFAULTS,
  YESHINVOICE_BASE_URL,
  YESHINVOICE_DOCUMENT,
  YESHINVOICE_DOCUMENT_URL,
} from "@/config/payment";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { SendOutcome } from "@/lib/orders/types";
import { foreignOf, toAgorot, type Order } from "@/lib/payment/order";

const TIMEOUT_MS = 20_000;

const SHIPPING_LABEL: Record<"fr" | "en" | "he", string> = {
  fr: "Livraison",
  en: "Shipping",
  he: "משלוח",
};

const COUPON_LABEL: Record<"fr" | "en" | "he", string> = {
  fr: "code promo",
  en: "coupon",
  he: "קופון",
};

type InvoiceLine = { name: string; sku: string; quantity: number; price: number };

/**
 * The machines at the price paid: the coupon is taken off each line, not written as a line
 * of its own. A discount that does not divide by the quantity makes two lines, one
 * hundredth apart, so that quantity × price adds up to exactly what was charged.
 */
function machineLines(order: Order, foreign: ForeignAmounts | null): InvoiceLine[] {
  const { coupon, locale } = order;
  const shares = (foreign ? foreign.shares : coupon?.shares) ?? {};
  return order.items.flatMap(({ product, quantity }) => {
    const { id: sku } = product;
    const price = foreign ? foreign.unitPrices[sku] : product.price;
    const share = shares[sku] ?? 0;
    if (!coupon || !share) return [{ name: product.name, sku, quantity, price }];
    const name = `${product.name} (${COUPON_LABEL[locale]} ${coupon.code})`;
    const paid = toAgorot(price) * quantity - share;
    const unit = Math.floor(paid / quantity);
    const dearer = paid - unit * quantity;
    return [
      { name, sku, quantity: quantity - dearer, price: unit / 100 },
      ...(dearer ? [{ name, sku, quantity: dearer, price: (unit + 1) / 100 }] : []),
    ];
  });
}

type YeshinvoiceProduct = {
  description: string;
  quantity: number;
  price: number;
  sku: string;
  taxable: boolean;
  tax: number;
  busid: number;
};

function buildProducts(order: Order): YeshinvoiceProduct[] {
  const products: YeshinvoiceProduct[] = machineLines(order, null).map(({ name, sku, quantity, price }) => ({
    description: name,
    quantity,
    price,
    sku,
    taxable: true,
    tax: 0,
    busid: 0,
  }));

  if (order.shipping.method === "home" && order.shipping.cost > 0) {
    products.push({
      description: SHIPPING_LABEL[order.locale],
      quantity: 1,
      price: order.shipping.cost,
      sku: "shipping",
      taxable: true,
      tax: 0,
      busid: 0,
    });
  }

  return products;
}

function buildOrderDetails(order: Order) {
  const c = order.customer;
  return {
    id: order.id,
    billing_first_name: c.firstName,
    billing_last_name: c.lastName,
    billing_email: c.email,
    billing_phone: c.phone,
    billing_address_1: c.address,
    billing_city: c.city,
    billing_country: c.country,
    billing_postcode: c.zip ?? "",
    total: order.total.toFixed(2),
    payment_method: order.paidWith === "paypal" ? "PayPal" : "Hyp Credit Card",
  };
}

/** "yyyy-MM-dd HH:mm" in Israel. */
const invoiceDate = (now: Date) =>
  new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" }).format(now);

/** In dollars or euros, at the rate kept with the order, so that the invoice says what the buyer paid. */
function foreignDocument(order: Order, foreign: ForeignAmounts, now: Date) {
  const { currencyId, langId, taxInvoiceReceipt, closed, vatIncluded, paidWithPayPal } = YESHINVOICE_DOCUMENT;
  const { customer: c } = order;
  const CurrencyID = currencyId[foreign.currency];
  const date = invoiceDate(now);
  const item = (Name: string, Sku: string, Quantity: number, Price: number) => ({
    Name, Sku, Quantity, Price, vatType: vatIncluded, CurrencyId: CurrencyID, Rate: foreign.rate,
  });
  return {
    Title: BRAND.name,
    DocumentType: taxInvoiceReceipt,
    statusID: closed,
    CurrencyID,
    ExchangeRate: foreign.rate,
    LangID: langId[order.locale],
    DateCreated: date,
    MaxDate: date,
    RoundPriceAuto: false,
    SendEmail: true,
    SendSMS: false,
    OrderNumber: order.id,
    // Yeshinvoice refuses a second document with the same key: at most 20 characters.
    DocumentUniqueKey: order.id,
    Customer: {
      Name: `${c.firstName} ${c.lastName}`,
      EmailAddress: c.email,
      Phone: c.phone,
      Address: c.address,
      City: c.city,
      ZipCode: c.zip ?? "",
      CountryCode: c.country,
    },
    items: [
      ...machineLines(order, foreign).map(({ name, sku, quantity, price }) => item(name, sku, quantity, price)),
      ...(foreign.shippingCost > 0 ? [item(SHIPPING_LABEL[order.locale], "shipping", 1, foreign.shippingCost)] : []),
    ],
    payments: [{ TypeID: paidWithPayPal, Price: foreign.total, DueDate: date.slice(0, 10) }],
  };
}

/**
 * "failed" only when Yeshinvoice says no, so that no document exists. A throw, a
 * timeout or an unreadable reply is "unknown": a second try could then issue a
 * second tax invoice.
 */
export async function sendInvoice(order: Order): Promise<SendOutcome> {
  const SecretKey = process.env.YESHINVOICE_SECRET_KEY;
  const UserKey = process.env.YESHINVOICE_USER_KEY;
  if (!SecretKey || !UserKey) {
    console.error("[yeshinvoice] YESHINVOICE_SECRET_KEY / YESHINVOICE_USER_KEY missing");
    return "failed";
  }

  const foreign = foreignOf(order);
  if (foreign) {
    return post(YESHINVOICE_DOCUMENT_URL, foreignDocument(order, foreign, new Date()), {
      Authorization: JSON.stringify({ secret: SecretKey, userkey: UserKey }),
    });
  }
  return post(YESHINVOICE_BASE_URL, {
    SecretKey,
    UserKey,
    InvoiceTitle: BRAND.name,
    CurrencyID: INVOICE_DEFAULTS.currencyId,
    LangID: YESHINVOICE_LANG_ID[order.locale],
    DocumentType: INVOICE_DEFAULTS.documentType,
    includeVat: INVOICE_DEFAULTS.includeVat,
    sendinvoice: INVOICE_DEFAULTS.sendSms,
    sendemail: INVOICE_DEFAULTS.sendEmail,
    OrderDetails: buildOrderDetails(order),
    Products: buildProducts(order),
    Coupons: [],
    Businesses: [],
  });
}

async function post(url: string, body: object, headers: Record<string, string> = {}): Promise<SendOutcome> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const reply = (await res.json()) as { Success?: unknown } | null;
  if (reply?.Success === true) return "sent";
  return reply?.Success === false ? "failed" : "unknown";
}
