/**
 * Hyp / YaadPay Pay-Protocol helpers (HMAC-SHA256 server-side via APISign).
 * Docs: https://hypay.docs.apiary.io/introduction/pay-protocol
 *
 * Magic numbers (template ID, currency, page-lang map) live in `config/`.
 */

import { HYP_BASE_URL, HYP_CURRENCY_CODE, HYP_TEMPLATE_ID } from "@/config/payment";
import { SITE_BASE_URL } from "@/config/brand";
import { HYP_PAGE_LANG } from "@/config/locales";
import { hypItemList } from "@/lib/payment/item-list";
import type { Order } from "@/lib/payment/order";

const HYP_TIMEOUT_MS = 15_000;

function creds() {
  const Masof = process.env.HYP_TERMINAL;
  const PassP = process.env.HYP_PASSP;
  const KEY = process.env.HYP_KEY;
  if (!Masof || !PassP || !KEY) {
    console.error("[hyp] HYP_TERMINAL / HYP_PASSP / HYP_KEY missing");
    throw new Error("Hyp is not configured");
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

/**
 * Build the user-facing Hyp payment URL from a server-priced order.
 * Uses Hyp's APISign endpoint so signing is done by Hyp itself (HMAC-SHA256).
 * Errors never include the request URL or Hyp's reply: both can hold credentials.
 */
export async function createPaymentUrl(order: Order): Promise<string> {
  const { Masof, PassP, KEY } = creds();
  const { customer: c, shipping } = order;

  const itemsLabel = order.items
    .map((i) => `${i.product.name} x${i.quantity}`)
    .join(", ");
  const shippingLabel =
    shipping.method === "pickup"
      ? ` | Retrait ${shipping.pickupCity}`
      : ` | Livraison ${shipping.cost}₪`;

  const params = new URLSearchParams({
    action: "APISign",
    What: "SIGN",
    KEY,
    PassP,
    Masof,
    Amount: order.total.toFixed(2),
    Info: (itemsLabel + shippingLabel).slice(0, 160),
    Order: order.id,
    UTF8: "True",
    UTF8out: "True",
    Sign: "True",
    MoreData: "True",
    PageLang: HYP_PAGE_LANG[order.locale],
    tmp: HYP_TEMPLATE_ID,
    Coin: HYP_CURRENCY_CODE,
    successUrl: `${SITE_BASE_URL}/${order.locale}/success`,
    cancelUrl: `${SITE_BASE_URL}/${order.locale}/cart`,
    ClientName: c.firstName,
    ClientLName: c.lastName,
    email: c.email,
    cell: c.phone,
    street: c.address,
    city: c.city,
  });
  if (c.zip) params.set("zip", c.zip);
  const itemList = hypItemList(order);
  if (itemList) {
    params.set("Pritim", "True");
    params.set("heshDesc", itemList);
  } else {
    console.error("[hyp] item list does not match the total, left out", { orderId: order.id });
  }

  const res = await fetch(`${HYP_BASE_URL}?${params.toString()}`, {
    signal: AbortSignal.timeout(HYP_TIMEOUT_MS),
  });
  const body = (await res.text()).trim();
  if (!res.ok || !body.includes("signature=")) throw new Error("Hyp SIGN refused");

  return `${HYP_BASE_URL}?${body}`;
}

/**
 * Ask Hyp whether a payment redirect is authentic. `forwarded` comes from
 * `parseRedirect`: original order, without the names we set ourselves.
 * True means "signed by Hyp", NOT "paid": see `lib/payment/paid-order.ts`.
 */
export async function verifyRedirect(forwarded: string): Promise<boolean> {
  const { Masof, PassP, KEY } = creds();
  const ours = new URLSearchParams({ action: "APISign", What: "VERIFY", Masof, KEY, PassP });

  const res = await fetch(`${HYP_BASE_URL}?${ours.toString()}&${forwarded}`, {
    signal: AbortSignal.timeout(HYP_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error("Hyp VERIFY unavailable");
  const codes = new URLSearchParams((await res.text()).trim()).getAll("CCode");
  return codes.length === 1 && codes[0] === "0";
}
