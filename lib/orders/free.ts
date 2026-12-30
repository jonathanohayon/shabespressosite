/** An order whose coupon leaves nothing to pay: placed at once, without Hyp or PayPal. */
import "server-only";

import { randomBytes } from "node:crypto";
import { FREE_ORDERS_GET_INVOICE } from "@/config/payment";
import { pickupCityName } from "@/lib/catalog";
import { holdCoupon } from "@/lib/coupons/check";
import type { CouponRefusal } from "@/lib/coupons/types";
import { query, transaction } from "@/lib/db";
import type { FreeOrderReply } from "@/lib/payment/checkout-contract";
import type { Consent } from "@/lib/payment/consent";
import type { OrderDraft } from "@/lib/payment/order";
import { fulfil } from "./fulfil";
import { createOrder, lockAttempt, newOrderId, ORDER_COLUMNS, toOrder, type OrderRow } from "./store";

const CONFIRMATION = /^[\w-]{32}$/;

type Found = OrderRow & { confirmation: string };

async function replyOf(row: Found): Promise<FreeOrderReply> {
  const { id, locale, shipping, invoice, email } = toOrder(row);
  const pickupCityId = shipping.method === "pickup" ? shipping.pickupCity : null;
  const pickupCity = pickupCityId === null ? null : await pickupCityName(pickupCityId, locale);
  return { ok: true, orderId: id, confirmation: row.confirmation, pickupCity, pickupCityId, invoice, email };
}

/** What the success page asks on every load. null = no such order. */
export async function freeOrderByConfirmation(confirmation: unknown): Promise<FreeOrderReply | null> {
  if (typeof confirmation !== "string" || !CONFIRMATION.test(confirmation)) return null;
  const [row] = await query<Found>(`SELECT ${ORDER_COLUMNS}, confirmation FROM orders WHERE confirmation = $1`, [confirmation]);
  return row ? replyOf(row) : null;
}

/** null when that order was not a free one. */
export async function freeOrderById(id: string): Promise<FreeOrderReply | null> {
  const [row] = await query<Found>(`SELECT ${ORDER_COLUMNS}, confirmation FROM orders WHERE id = $1 AND confirmation IS NOT NULL`, [id]);
  return row ? replyOf(row) : null;
}

/** One order for each attempt, however many times it is asked. The caller has checked that the total is 0. */
export async function placeFreeOrder(
  draft: OrderDraft,
  attemptId: string | null,
  consent: Consent,
): Promise<{ placed: FreeOrderReply } | { paidOrderId: string } | { refused: CouponRefusal }> {
  const { coupon, customer, foreign } = draft;
  if (!coupon || draft.total !== 0) throw new Error("not a free order");
  const order = { ...draft, id: await newOrderId(), paidWith: "free" as const };
  const confirmation = randomBytes(24).toString("base64url");

  const stop = await transaction(async (client) => {
    const paidOrderId = attemptId && (await lockAttempt(client, attemptId));
    if (paidOrderId) return { paidOrderId };
    const refused = await holdCoupon(client, coupon.id, customer.email);
    if (refused) return { refused };
    await createOrder(order, attemptId, consent, client);
    await client.query(
      `UPDATE orders SET status = 'paid', paid_at = now(), paid_with = 'free', confirmation = $2, foreign_amounts = $3,
              invoice = $4, invoice_at = now(), email = 'pending', email_at = now() WHERE id = $1`,
      [order.id, confirmation, foreign ? JSON.stringify(foreign) : null, FREE_ORDERS_GET_INVOICE ? "pending" : "skipped"],
    );
    return null;
  });
  if (stop) return stop;

  await fulfil(order);
  const placed = await freeOrderByConfirmation(confirmation);
  if (!placed) throw new Error("free order not found after it was placed");
  return { placed };
}
