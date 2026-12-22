/**
 * The canonical order, signed by the server and carried by the buyer's browser
 * until the payment comes back. Signed, not encrypted: it only returns to the
 * buyer who typed the data. It holds personal data, so never log it.
 *
 * Known limit: without a database, a buyer can present their OWN paid order
 * again until it expires. The orders table will close this.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Order, OrderDraft } from "./order";

export const ORDER_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const KEY_LABEL = "shabespresso/order-token/v1";
const MAX_TOKEN_LENGTH = 16_384;
const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // 32 symbols, no I L O U
const ID_LENGTH = 14; // 70 random bits

function sign(payload: string): string {
  const secret = process.env.HYP_KEY;
  if (!secret) throw new Error("HYP_KEY is not set");
  // Derived key: a token signature is never a value computed with HYP_KEY itself.
  const key = createHmac("sha256", secret).update(KEY_LABEL).digest();
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function newOrder(draft: OrderDraft, now = Date.now()): Order {
  const id = Array.from(randomBytes(ID_LENGTH), (b) => ID_ALPHABET[b & 31]).join("");
  return { ...draft, id: `SB${id}`, issuedAt: now };
}

export function signOrder(order: Order): string {
  const payload = Buffer.from(JSON.stringify(order), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The order, or null when the token is malformed, altered or expired. */
export function readOrderToken(token: unknown, now = Date.now()): Order | null {
  if (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;

  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return null;
  }

  const order = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Order;
  return now < order.issuedAt + ORDER_TOKEN_TTL_MS ? order : null;
}
