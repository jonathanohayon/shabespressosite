/**
 * Hyp / YaadPay Pay-Protocol helpers (HMAC-SHA256 server-side via APISign).
 * Docs: https://hypay.docs.apiary.io/introduction/pay-protocol
 *
 * Magic numbers (template ID, currency, page-lang map) live in `config/`.
 */

import { HYP_BASE_URL, HYP_CURRENCY_CODE, HYP_TEMPLATE_ID } from "@/config/payment";
import { HYP_PAGE_LANG, pickLocale } from "@/config/locales";

function creds() {
  const Masof = process.env.HYP_TERMINAL;
  const PassP = process.env.HYP_PASSP;
  const KEY = process.env.HYP_KEY;
  if (!Masof || !PassP || !KEY) {
    throw new Error("Hyp non configuré (HYP_TERMINAL / HYP_PASSP / HYP_KEY manquants)");
  }
  return { Masof, PassP, KEY };
}

export type CartLine = {
  product: { id: string; name: string; price: number };
  quantity: number;
};

export type Customer = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  zip?: string;
};

export type ShippingChoice =
  | { method: "pickup"; pickupCity: string; cost: 0 }
  | { method: "home"; cost: number };

export type PaySignInput = {
  total: number;
  items: CartLine[];
  locale: string;
  baseUrl: string;
  order?: string;
  customer?: Customer;
  shipping?: ShippingChoice;
};

/**
 * Build the user-facing Hyp payment URL.
 * Uses Hyp's APISign endpoint so signing is done by Hyp itself (HMAC-SHA256).
 */
export async function createPaymentUrl(input: PaySignInput): Promise<string> {
  const { Masof, PassP, KEY } = creds();
  const order = input.order ?? `SB${Date.now()}`;

  const itemsLabel = input.items
    .map((i) => `${i.product.name} x${i.quantity}`)
    .join(", ");
  const shippingLabel = input.shipping
    ? input.shipping.method === "pickup"
      ? ` | Retrait ${input.shipping.pickupCity}`
      : ` | Livraison ${input.shipping.cost}₪`
    : "";
  const info = (itemsLabel + shippingLabel).slice(0, 160) || "Shabespresso";

  const params = new URLSearchParams({
    action: "APISign",
    What: "SIGN",
    KEY,
    PassP,
    Masof,
    Amount: Number(input.total).toFixed(2),
    Info: info,
    Order: order,
    UTF8: "True",
    UTF8out: "True",
    Sign: "True",
    MoreData: "True",
    PageLang: HYP_PAGE_LANG[pickLocale(input.locale)],
    tmp: HYP_TEMPLATE_ID,
    Coin: HYP_CURRENCY_CODE,
    successUrl: `${input.baseUrl}/${input.locale}/success`,
    cancelUrl: `${input.baseUrl}/${input.locale}/cart`,
  });

  if (input.customer) {
    const c = input.customer;
    if (c.firstName) params.set("ClientName", c.firstName);
    if (c.lastName) params.set("ClientLName", c.lastName);
    if (c.email) params.set("email", c.email);
    if (c.phone) params.set("cell", c.phone);
    if (c.address) params.set("street", c.address);
    if (c.city) params.set("city", c.city);
    if (c.zip) params.set("zip", c.zip);
  }

  const res = await fetch(`${HYP_BASE_URL}?${params.toString()}`);
  const body = (await res.text()).trim();

  if (!res.ok || !body.includes("signature=")) {
    throw new Error(`Hyp APISign failed: ${body.slice(0, 300)}`);
  }

  return `${HYP_BASE_URL}?${body}`;
}

/**
 * Verify the redirect-back from Hyp via APISign&What=VERIFY.
 * Returns the parsed Hyp response. CCode === "0" means success.
 */
export async function verifyPayment(
  redirectParams: Record<string, string>,
): Promise<{
  ok: boolean;
  ccode: string | null;
  raw: Record<string, string>;
}> {
  const { Masof, PassP, KEY } = creds();

  const params = new URLSearchParams({
    action: "APISign",
    What: "VERIFY",
    KEY,
    PassP,
    Masof,
    ...redirectParams,
  });

  const res = await fetch(`${HYP_BASE_URL}?${params.toString()}`);
  const body = (await res.text()).trim();
  const parsed: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(body)) parsed[k] = v;

  return {
    ok: parsed["CCode"] === "0",
    ccode: parsed["CCode"] ?? null,
    raw: parsed,
  };
}
