/**
 * Yeshinvoice (יש חשבונית) — auto-emit a tax invoice/receipt by email
 * after a paid order. Endpoint, magic IDs and per-locale lang map live in
 * `config/payment.ts` + `config/locales.ts`.
 *
 * Endpoint: POST `YESHINVOICE_BASE_URL` (defaults to /api/v1/wcOrder)
 * Auth: SecretKey + UserKey in body.
 */

import { BRAND } from "@/config/brand";
import { YESHINVOICE_LANG_ID, pickLocale } from "@/config/locales";
import { INVOICE_DEFAULTS, YESHINVOICE_BASE_URL } from "@/config/payment";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";

const SHIPPING_LABEL: Record<"fr" | "en" | "he", string> = {
  fr: "Livraison",
  en: "Shipping",
  he: "משלוח",
};

export type SendInvoiceInput = {
  items: CartLine[];
  customer: Customer;
  total: number;
  shipping?: ShippingChoice;
  locale: string;
  orderId?: string;
};

export type YeshinvoiceResult = {
  ok: boolean;
  pdfUrl?: string;
  raw: unknown;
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

function buildProducts(input: SendInvoiceInput): YeshinvoiceProduct[] {
  const locale = pickLocale(input.locale);
  const products: YeshinvoiceProduct[] = input.items.map((line) => ({
    description: line.product.name,
    quantity: line.quantity,
    price: line.product.price,
    sku: line.product.id,
    taxable: true,
    tax: 0,
    busid: 0,
  }));

  if (input.shipping?.method === "home" && input.shipping.cost > 0) {
    products.push({
      description: SHIPPING_LABEL[locale],
      quantity: 1,
      price: input.shipping.cost,
      sku: "shipping",
      taxable: true,
      tax: 0,
      busid: 0,
    });
  }

  return products;
}

function buildOrderDetails(input: SendInvoiceInput) {
  const c = input.customer;
  return {
    id: input.orderId ?? "",
    billing_first_name: c.firstName,
    billing_last_name: c.lastName,
    billing_email: c.email,
    billing_phone: c.phone,
    billing_address_1: c.address,
    billing_city: c.city,
    billing_country: c.country,
    billing_postcode: c.zip ?? "",
    total: Number(input.total).toFixed(2),
    payment_method: "Hyp Credit Card",
  };
}

export async function sendInvoice(
  input: SendInvoiceInput,
): Promise<YeshinvoiceResult> {
  const SecretKey = process.env.YESHINVOICE_SECRET_KEY;
  const UserKey = process.env.YESHINVOICE_USER_KEY;
  if (!SecretKey || !UserKey) {
    throw new Error(
      "Yeshinvoice non configuré (YESHINVOICE_SECRET_KEY / YESHINVOICE_USER_KEY manquants)",
    );
  }

  const body = {
    SecretKey,
    UserKey,
    InvoiceTitle: BRAND.name,
    CurrencyID: INVOICE_DEFAULTS.currencyId,
    LangID: YESHINVOICE_LANG_ID[pickLocale(input.locale)],
    DocumentType: INVOICE_DEFAULTS.documentType,
    includeVat: INVOICE_DEFAULTS.includeVat,
    sendinvoice: INVOICE_DEFAULTS.sendSms,
    sendemail: INVOICE_DEFAULTS.sendEmail,
    OrderDetails: buildOrderDetails(input),
    Products: buildProducts(input),
    Coupons: [],
    Businesses: [],
  };

  const res = await fetch(YESHINVOICE_BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text };
  }

  const ok =
    typeof parsed === "object" &&
    parsed !== null &&
    (parsed as { Success?: boolean }).Success === true;

  const pdfUrl =
    typeof parsed === "object" && parsed !== null
      ? (parsed as { ReturnValue?: { pdfurl?: string } }).ReturnValue?.pdfurl
      : undefined;

  return { ok, pdfUrl: pdfUrl || undefined, raw: parsed };
}
