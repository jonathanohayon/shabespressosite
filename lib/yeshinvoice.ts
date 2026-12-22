/**
 * Yeshinvoice (יש חשבונית) — auto-emit a tax invoice/receipt by email
 * after a paid order. Endpoint, magic IDs and per-locale lang map live in
 * `config/payment.ts` + `config/locales.ts`.
 *
 * Endpoint: POST `YESHINVOICE_BASE_URL` (defaults to /api/v1/wcOrder)
 * Auth: SecretKey + UserKey in body.
 */

import { BRAND } from "@/config/brand";
import { YESHINVOICE_LANG_ID } from "@/config/locales";
import { INVOICE_DEFAULTS, YESHINVOICE_BASE_URL } from "@/config/payment";
import type { SendOutcome } from "@/lib/orders/types";
import { dollarsOf, type Order } from "@/lib/payment/order";

const TIMEOUT_MS = 20_000;

const SHIPPING_LABEL: Record<"fr" | "en" | "he", string> = {
  fr: "Livraison",
  en: "Shipping",
  he: "משלוח",
};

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
  const products: YeshinvoiceProduct[] = order.items.map((line) => ({
    description: line.product.name,
    quantity: line.quantity,
    price: line.product.price,
    sku: line.product.id,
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

/**
 * "failed" only when Yeshinvoice says no, so that no document exists. A throw, a
 * timeout or an unreadable reply is "unknown": a second try could then issue a
 * second tax invoice.
 */
export async function sendInvoice(order: Order): Promise<SendOutcome> {
  if (dollarsOf(order)) {
    // An invoice in shekels would not be what the buyer paid.
    console.error("[yeshinvoice] no invoice in dollars yet, make it by hand", { orderId: order.id });
    return "failed";
  }
  const SecretKey = process.env.YESHINVOICE_SECRET_KEY;
  const UserKey = process.env.YESHINVOICE_USER_KEY;
  if (!SecretKey || !UserKey) {
    console.error("[yeshinvoice] YESHINVOICE_SECRET_KEY / YESHINVOICE_USER_KEY missing");
    return "failed";
  }

  const body = {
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
  };

  const res = await fetch(YESHINVOICE_BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const reply = (await res.json()) as { Success?: unknown } | null;
  if (reply?.Success === true) return "sent";
  return reply?.Success === false ? "failed" : "unknown";
}
