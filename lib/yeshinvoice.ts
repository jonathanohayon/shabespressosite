/**
 * Yeshinvoice (יש חשבונית) — auto-emit a tax invoice/receipt by email after a paid order.
 * Endpoint: POST https://api.yeshinvoice.co.il/api/v1/wcOrder
 * Auth: SecretKey + UserKey in body.
 */

import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";

const ENDPOINT =
  process.env.YESHINVOICE_API_URL ||
  "https://api.yeshinvoice.co.il/api/v1/wcOrder";

const LANG_ID: Record<string, number> = { fr: 282, en: 139, he: 359 };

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

  const Products = input.items.map((line) => ({
    description: line.product.name,
    quantity: line.quantity,
    price: line.product.price,
    sku: line.product.id,
    taxable: true,
    tax: 0,
    busid: 0,
  }));

  if (input.shipping && input.shipping.method === "home" && input.shipping.cost > 0) {
    Products.push({
      description: `Livraison · ${input.locale === "he" ? "משלוח" : input.locale === "en" ? "Shipping" : "Livraison"}`,
      quantity: 1,
      price: input.shipping.cost,
      sku: "shipping",
      taxable: true,
      tax: 0,
      busid: 0,
    });
  }

  const body = {
    SecretKey,
    UserKey,
    InvoiceTitle: "Shabespresso",
    CurrencyID: 1,
    LangID: LANG_ID[input.locale] ?? LANG_ID.fr,
    DocumentType: 9,
    includeVat: "1",
    sendinvoice: "0",
    sendemail: "1",
    OrderDetails: {
      id: input.orderId ?? "",
      billing_first_name: input.customer.firstName,
      billing_last_name: input.customer.lastName,
      billing_email: input.customer.email,
      billing_phone: input.customer.phone,
      billing_address_1: input.customer.address,
      billing_city: input.customer.city,
      billing_country: input.customer.country,
      billing_postcode: input.customer.zip ?? "",
      total: Number(input.total).toFixed(2),
      payment_method: "Hyp Credit Card",
    },
    Products,
    Coupons: [],
    Businesses: [],
  };

  const res = await fetch(ENDPOINT, {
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

  const success =
    typeof parsed === "object" &&
    parsed !== null &&
    (parsed as { Success?: boolean }).Success === true;

  const pdfUrl =
    typeof parsed === "object" &&
    parsed !== null &&
    (parsed as { ReturnValue?: { pdfurl?: string } }).ReturnValue?.pdfurl;

  return { ok: success, pdfUrl: pdfUrl || undefined, raw: parsed };
}
