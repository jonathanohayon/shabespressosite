/**
 * PayPal Orders v2: the server creates the order and takes the money.
 * https://developer.paypal.com/docs/api/orders/v2/
 * Errors never carry PayPal's reply: it names the buyer.
 */
import "server-only";

import { randomUUID } from "node:crypto";
import { BRAND } from "@/config/brand";
import type { Locale } from "@/config/locales";
import type { OrderDraft } from "@/lib/payment/order";

const TIMEOUT_MS = 20_000;
const HOSTS = { live: "https://api-m.paypal.com", sandbox: "https://api-m.sandbox.paypal.com" } as const;

/** Railway sets several variables with this prefix on everything it runs. */
const onRailway = () => Object.keys(process.env).some((name) => name.startsWith("RAILWAY_"));

/**
 * null = PayPal is not offered: one of the four variables is missing, or it is the
 * sandbox on the real site, where play money would buy a machine and a tax invoice.
 */
function config() {
  const {
    PAYPAL_CLIENT_ID: clientId,
    PAYPAL_CLIENT_SECRET: secret,
    PAYPAL_WEBHOOK_ID: webhookId,
    PAYPAL_ENV: env,
  } = process.env;
  if (!clientId || !secret || !webhookId || (env !== "live" && env !== "sandbox")) return null;
  if (env === "sandbox" && onRailway()) return null;
  return { clientId, secret, webhookId, base: process.env.PAYPAL_API_URL || HOSTS[env] };
}

/** The public half of the keys, for PayPal's button. */
export const paypalClientId = (): string | null => config()?.clientId ?? null;

type Json = Record<string, unknown>;
type Reply = { status: number; body: Json; debugId: string | null };

let token: { key: string; value: string; until: number } | null = null;

async function accessToken({ clientId, secret, base }: NonNullable<ReturnType<typeof config>>) {
  const key = `${base} ${clientId}`;
  if (token?.key === key && Date.now() < token.until) return token.value;
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!res.ok || !data?.access_token) throw new Error(`PayPal sign-in refused (${res.status})`);
  token = { key, value: data.access_token, until: Date.now() + ((data.expires_in ?? 0) - 60) * 1000 };
  return token.value;
}

/** Throws when PayPal gave no answer. */
async function call(method: "GET" | "POST", path: string, body?: string): Promise<Reply> {
  const keys = config();
  if (!keys) throw new Error("PayPal is not configured");
  const res = await fetch(`${keys.base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(keys)}`,
      "Content-Type": "application/json",
      ...(method === "POST" ? { "PayPal-Request-Id": randomUUID() } : {}),
    },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401) token = null;
  return {
    status: res.status,
    body: ((await res.json().catch(() => null)) ?? {}) as Json,
    debugId: res.headers.get("PayPal-Debug-Id"),
  };
}

const PAYPAL_LOCALE: Record<Locale, string> = { fr: "fr-FR", en: "en-US", he: "he-IL" };

/** To a buyer in Israel, PayPal offers Hebrew and English only: asked for French, it opens in Hebrew. */
const paypalLocale = ({ locale, customer }: Pick<OrderDraft, "locale" | "customer">) =>
  PAYPAL_LOCALE[locale === "fr" && customer.country === "IL" ? "en" : locale];

const PAYPAL_ID = /^[A-Za-z0-9-]{8,64}$/;
export const isPayPalId = (value: unknown): value is string => typeof value === "string" && PAYPAL_ID.test(value);


/** Tells PayPal what is bought and our order number, and nothing about the buyer. */
export async function createPayPalOrder(order: OrderDraft & { id: string }): Promise<string> {
  const { foreign } = order;
  const money = (amount: number) => ({ currency_code: foreign?.currency ?? "ILS", value: amount.toFixed(2) });
  const { total, subtotal, shippingCost, discount } =
    foreign ?? { ...order, shippingCost: order.shipping.cost, discount: order.coupon?.discount };
  const { status, body, debugId } = await call(
    "POST",
    "/v2/checkout/orders",
    JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: order.id,
          invoice_id: order.id,
          amount: {
            ...money(total),
            breakdown: {
              item_total: money(subtotal),
              shipping: money(shippingCost),
              ...(discount && { discount: money(discount) }),
            },
          },
          items: order.items.map(({ product, quantity }) => ({
            name: product.name,
            quantity: String(quantity),
            unit_amount: money(foreign ? foreign.unitPrices[product.id] : product.price),
          })),
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: BRAND.name,
            locale: paypalLocale(order),
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
          },
        },
      },
    }),
  );
  if (status >= 300 || !isPayPalId(body.id)) {
    console.error("[paypal] order refused", { orderId: order.id, status, issue: issueOf(body), debugId });
    throw new Error("PayPal refused the order");
  }
  return body.id;
}

function issueOf(body: Json): string {
  const [detail] = Array.isArray(body.details) ? (body.details as Json[]) : [];
  return String(detail?.issue ?? body.name ?? "").slice(0, 80);
}

/** "accepted" is not "paid": only `getPayPalOrder` tells. Throws when PayPal gave no clear answer. */
export async function capturePayPalOrder(id: string): Promise<{ accepted: true } | { accepted: false; issue: string }> {
  const { status, body, debugId } = await call("POST", `/v2/checkout/orders/${id}/capture`, "{}");
  if (status < 300) return { accepted: true };
  const issue = issueOf(body);
  console.error("[paypal] capture refused", { paypalOrderId: id, status, issue, debugId });
  if (status >= 500) throw new Error("PayPal capture unclear");
  return { accepted: false, issue };
}

export type PayPalOrder = {
  /** CREATED, SAVED, APPROVED, VOIDED, COMPLETED or PAYER_ACTION_REQUIRED. */
  status: string;
  /** Our order number. */
  customId: string | null;
  /** `status`: COMPLETED, DECLINED, PARTIALLY_REFUNDED, PENDING, REFUNDED or FAILED. */
  captures: { id: string; status: string; reason: string | null; amount: string; currency: string }[];
};

/** null when PayPal no longer knows it. */
export async function getPayPalOrder(id: string): Promise<PayPalOrder | null> {
  const { status, body, debugId } = await call("GET", `/v2/checkout/orders/${id}`);
  if (status === 404) return null;
  if (status !== 200 || typeof body.status !== "string") {
    console.error("[paypal] order unreadable", { paypalOrderId: id, status, debugId });
    throw new Error("PayPal order unreadable");
  }
  const [unit] = Array.isArray(body.purchase_units) ? (body.purchase_units as Json[]) : [];
  const captures = ((unit?.payments as Json | undefined)?.captures ?? []) as Json[];
  return {
    status: body.status,
    customId: typeof unit?.custom_id === "string" ? unit.custom_id : null,
    captures: captures.map((capture) => {
      const amount = (capture.amount ?? {}) as Json;
      const reason = (capture.status_details as Json | undefined)?.reason;
      return {
        id: String(capture.id ?? ""),
        status: String(capture.status ?? ""),
        reason: typeof reason === "string" ? reason : null,
        amount: String(amount.value ?? ""),
        currency: String(amount.currency_code ?? ""),
      };
    }),
  };
}

/** COMPLETED, DECLINED, PARTIALLY_REFUNDED, PENDING, REFUNDED or FAILED. Throws when PayPal does not say. */
export async function captureStatus(id: string): Promise<string> {
  const { status, body, debugId } = await call("GET", `/v2/payments/captures/${id}`);
  if (status !== 200 || typeof body.status !== "string") {
    console.error("[paypal] payment unreadable", { captureId: id, status, debugId });
    throw new Error("PayPal payment unreadable");
  }
  return body.status;
}

export type PayPalRefund =
  | { result: "refunded"; id: string | null }
  /** Certain: no money moved. */
  | { result: "refused"; code: string }
  | { result: "unknown" };

/** Gives the whole payment back. Whatever is not a clear answer is checked, then "unknown". */
export async function refundPayPal(captureId: string): Promise<PayPalRefund> {
  // Asked first: the owner may have done it in PayPal, in full or in part.
  let before: string;
  try {
    before = await captureStatus(captureId);
  } catch {
    return { result: "refused", code: "PAYPAL_UNAVAILABLE" };
  }
  if (before === "REFUNDED") return { result: "refunded", id: null };
  if (before !== "COMPLETED") return { result: "refused", code: before };

  let refusal: string | null = null;
  try {
    const { status, body, debugId } = await call("POST", `/v2/payments/captures/${captureId}/refund`, "{}");
    if (status < 300 && body.status === "COMPLETED") {
      return { result: "refunded", id: typeof body.id === "string" ? body.id : null };
    }
    console.error("[paypal] refund not completed", { captureId, status, issue: issueOf(body), debugId });
    if (status >= 400 && status < 500) refusal = issueOf(body) || String(status);
  } catch {
    // No answer: the money may have moved.
  }
  const after = await captureStatus(captureId).catch(() => null);
  if (after === "REFUNDED") return { result: "refunded", id: null };
  return after === "COMPLETED" && refusal ? { result: "refused", code: refusal } : { result: "unknown" };
}

/**
 * Asks PayPal whether it sent this notification. `raw` is passed on byte for byte:
 * the signature covers the text as it was received.
 */
export async function isAuthenticWebhook(headers: Headers, raw: string): Promise<boolean> {
  const keys = config();
  const sent = {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
  };
  if (!keys || Object.values(sent).some((value) => !value)) return false;
  const fields = JSON.stringify({ ...sent, webhook_id: keys.webhookId });
  const { status, body } = await call(
    "POST",
    "/v1/notifications/verify-webhook-signature",
    `${fields.slice(0, -1)},"webhook_event":${raw}}`,
  );
  if (status !== 200) throw new Error("PayPal could not check a notification");
  return body.verification_status === "SUCCESS";
}
