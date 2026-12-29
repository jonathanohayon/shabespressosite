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
import { hypInvoiceLines } from "@/lib/invoice-lines";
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
  /** `cost` is everything the delivery is charged; `customs` is the part of it for customs. */
  | { method: "home"; cost: number; customs?: number };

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
  });
  // A buyer who comes to fetch the order gives no address.
  if (c.address) params.set("street", c.address);
  if (c.city) params.set("city", c.city);
  if (c.zip) params.set("zip", c.zip);
  if (order.invoiceBy === "hyp") {
    // Hyp issues the tax invoice with the payment and e-mails it to `email`.
    // https://developers.hyp.co.il/pay/invoicing/basic-invoicing
    params.set("SendHesh", "True");
    params.set("Pritim", "True");
    params.set("heshDesc", hypInvoiceLines(order));
    params.set("EZ.lang", order.locale === "he" ? "he" : "en");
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

/**
 * The address where a browser downloads the invoice of a payment. Hyp signs it: it carries
 * neither the key nor the password, and one that did would be refused here.
 */
export async function hypInvoiceLink(transactionId: string): Promise<string | null> {
  const { Masof, PassP, KEY } = creds();
  const params = new URLSearchParams({
    action: "APISign", What: "SIGN", KEY, PassP, Masof, TransId: transactionId, type: "EZCOUNT", ACTION: "PrintHesh",
  });
  try {
    const res = await fetch(`${HYP_BASE_URL}?${params}`, { cache: "no-store", signal: AbortSignal.timeout(HYP_TIMEOUT_MS) });
    const body = (await res.text()).trim();
    const signed = new URLSearchParams(body);
    const names = [...signed.keys()].map((name) => name.toLowerCase());
    if (!res.ok || !signed.get("signature") || signed.get("TransId") !== transactionId) return null;
    if (/[\s<>"]/.test(body) || names.includes("key") || names.includes("passp") || body.includes(KEY) || body.includes(PassP)) return null;
    return `${HYP_BASE_URL}?${body}`;
  } catch {
    // The cause is dropped on purpose: it can carry the URL and its keys.
    return null;
  }
}

/** True only when Hyp hands out a PDF for this payment. */
export async function hypInvoiceExists(transactionId: string): Promise<boolean> {
  const link = await hypInvoiceLink(transactionId);
  if (!link) return false;
  try {
    const res = await fetch(link, { cache: "no-store", signal: AbortSignal.timeout(HYP_TIMEOUT_MS) });
    const start = new TextDecoder("latin1").decode((await res.arrayBuffer()).slice(0, 5));
    return res.ok && start === "%PDF-";
  } catch {
    return false;
  }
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

/**
 * What may be logged about an answer that was not a success. Never the URL, the
 * body or another value: they can hold the password or the buyer's details.
 */
export type HypTrace = {
  action: string;
  /** The kind of failure when no answer came, such as "TimeoutError". */
  failure?: string;
  status?: number;
  type?: string;
  length?: number;
  ccode?: string;
  fields?: string[];
  transId?: "same" | "different" | "absent";
  reversalStatus?: string;
};

/** A short code as it is; anything else is only said to be there. */
const shortCode = (values: string[]) =>
  values.length === 0 ? "absent" : values.length > 1 ? "repeated" : /^\d{1,6}$/.test(values[0]) ? values[0] : "unreadable";

function describe(action: string, transactionId: string, res: Response, body: string): HypTrace {
  const answer = new URLSearchParams(body);
  const ids = answer.getAll("TransId");
  return {
    action,
    status: res.status,
    type: /^[\w.+/-]{1,40}/.exec(res.headers.get("content-type") ?? "")?.[0] ?? "absent",
    length: body.length,
    ccode: shortCode(answer.getAll("CCode")),
    // Of a page or a sentence, no word is taken for a field name.
    fields: body.includes("<") ? [] : [...answer.keys()].filter((name) => /^[A-Za-z]\w{0,19}$/.test(name)).slice(0, 20),
    transId: ids.length === 0 ? "absent" : ids.length === 1 && ids[0] === transactionId ? "same" : "different",
    reversalStatus: shortCode(answer.getAll("ReversalStatus")),
  };
}

/** `answer` is null when it is missing, late or not readable: the request may have worked. */
async function ask(
  action: "CancelTrans" | "zikoyAPI",
  transactionId: string,
  extra: Record<string, string> = {},
): Promise<{ answer: URLSearchParams | null; trace: HypTrace }> {
  const { Masof, PassP } = creds();
  try {
    const params = new URLSearchParams({ action, TransId: transactionId, ...extra, Masof, PassP });
    const res = await fetch(`${HYP_BASE_URL}?${params}`, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(HYP_TIMEOUT_MS),
    });
    const body = (await res.text()).trim();
    const answer = new URLSearchParams(body);
    const codes = answer.getAll("CCode");
    return {
      answer: res.ok && codes.length === 1 && /^\d{1,4}$/.test(codes[0]) ? answer : null,
      trace: describe(action, transactionId, res, body),
    };
  } catch (error) {
    // The name only: the message and the cause can carry the URL and its password.
    return { answer: null, trace: { action, failure: (error as Error).name } };
  }
}

/**
 * Returns the whole payment to the buyer: undone if Hyp has not charged the card
 * yet, refunded otherwise. MOVES MONEY: call it only after `claimRefund`. The
 * second request is sent only when Hyp clearly answered that it is too late for
 * the first, so the buyer is never paid back twice. With `cancelOnly` it is never
 * sent: Hyp also answers "too late" for a payment that is already cancelled.
 * https://developers.hyp.co.il/pay/common-use-cases/refunds
 */
export async function refundTransaction(
  transactionId: string,
  total: number,
  { cancelOnly }: { cancelOnly: boolean },
): Promise<RefundAnswer & { traces: HypTrace[] }> {
  const { answer: cancel, trace: first } = await ask("CancelTrans", transactionId);
  const cancelCode = cancel?.get("CCode");
  if (cancel?.get("ReversalStatus") === "777" && cancelCode === "0" && cancel.get("TransId") === transactionId) {
    return { result: "cancelled", traces: [first] };
  }
  if (cancelCode && isRefusal(cancelCode)) return { result: "refused", code: cancelCode, traces: [first] };
  if (cancelCode !== NOT_CANCELLABLE || cancelOnly) return { result: "unknown", traces: [first] };

  const { answer: refund, trace: second } = await ask("zikoyAPI", transactionId, { Amount: total.toFixed(2) });
  const traces = [first, second];
  const code = refund?.get("CCode");
  if (code && isRefusal(code)) return { result: "refused", code, traces };
  if (!refund || code !== "0") return { result: "unknown", traces };
  const id = refund.get("Id");
  return { result: "refunded", id: id && /^\d{1,20}$/.test(id) ? id : null, traces };
}
