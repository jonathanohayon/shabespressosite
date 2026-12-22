/**
 * Hyp / YaadPay Pay-Protocol helpers (HMAC-SHA256 server-side via APISign).
 * Docs: https://hypay.docs.apiary.io/introduction/pay-protocol
 *
 * Magic numbers (template ID, currency, page-lang map) live in `config/`.
 */

import {
  HYP_BASE_URL,
  HYP_CURRENCY_CODE,
  HYP_TEMPLATE_ID,
  MAX_INSTALMENTS,
} from "@/config/payment";
import { SITE_BASE_URL } from "@/config/brand";
import { HYP_PAGE_LANG } from "@/config/locales";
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
    // Tash is the highest number the buyer can pick; type 1 is without interest.
    // https://developers.hyp.co.il/pay/common-use-cases/installments
    Tash: String(MAX_INSTALMENTS),
    tashType: "1",
    ShowEngTashText: "True",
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

export type RefundAnswer =
  | { result: "cancelled" }
  /** `id`: Hyp's number of the new transaction. */
  | { result: "refunded"; id: string | null }
  /** Certain: no money moved. */
  | { result: "refused"; code: string }
  | { result: "unknown" };

/** "Already transmitted or it does not exist": not a proof that it was ever paid. */
const NOT_CANCELLABLE = "920";
/**
 * Codes that Hyp documents as a refusal: card declined, amount too high, no
 * transaction, no permission, wrong password. Any other one may hide a success.
 * https://developers.hyp.co.il/pay/reference/response-status-codes
 */
const isRefusal = (code: string) =>
  /^([1-8]|12|16|17|33|250|901|902)$/.test(code) || (Number(code) >= 300 && Number(code) <= 354);

/** Hyp's answer; null when it is missing, late or not readable: the request may have worked. */
async function ask(params: Record<string, string>): Promise<URLSearchParams | null> {
  const { Masof, PassP } = creds();
  try {
    const url = `${HYP_BASE_URL}?${new URLSearchParams({ ...params, Masof, PassP })}`;
    const res = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(HYP_TIMEOUT_MS),
    });
    const answer = new URLSearchParams((await res.text()).trim());
    const codes = answer.getAll("CCode");
    return res.ok && codes.length === 1 && /^\d{1,4}$/.test(codes[0]) ? answer : null;
  } catch {
    return null; // the cause is dropped on purpose: it can carry the URL and its password
  }
}

/**
 * Returns the whole payment to the buyer: undone if Hyp has not charged the card
 * yet, refunded otherwise. MOVES MONEY: call it only after `claimRefund`. The
 * second request is sent only when Hyp clearly answered that it is too late for
 * the first, so the buyer is never paid back twice.
 * https://developers.hyp.co.il/pay/common-use-cases/refunds
 */
export async function refundTransaction(transactionId: string, total: number): Promise<RefundAnswer> {
  const cancel = await ask({ action: "CancelTrans", TransId: transactionId });
  const cancelCode = cancel?.get("CCode");
  if (cancel?.get("ReversalStatus") === "777" && cancelCode === "0" && cancel.get("TransId") === transactionId) {
    return { result: "cancelled" };
  }
  if (cancelCode && isRefusal(cancelCode)) return { result: "refused", code: cancelCode };
  if (cancelCode !== NOT_CANCELLABLE) return { result: "unknown" };

  const refund = await ask({ action: "zikoyAPI", TransId: transactionId, Amount: total.toFixed(2) });
  const code = refund?.get("CCode");
  if (code && isRefusal(code)) return { result: "refused", code };
  if (!refund || code !== "0") return { result: "unknown" };
  const id = refund.get("Id");
  return { result: "refunded", id: id && /^\d{1,20}$/.test(id) ? id : null };
}
