/** The orders table. Amounts are stored in agorot and handed out in shekels. */
import "server-only";

import type { PoolClient } from "pg";
import type {
  CancelResult,
  HandoverResult,
  DeliveryStatus,
  OrderStatus,
  PaidWith,
  RefundHow,
  RefundResult,
  RefundSeen,
  RefundStatus,
  ResolveRefundResult,
  RetryResult,
  SecondPaymentOutcome,
  SettleSecondPaymentRequest,
  SettleSecondPaymentResult,
} from "@/lib/admin/types";
import type { Locale } from "@/config/locales";
import { customsOf } from "@/lib/invoice-lines";
import type { OrderCoupon } from "@/lib/coupons/types";
import { query, transaction } from "@/lib/db";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import type { Consent } from "@/lib/payment/consent";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { InvoiceDocument } from "@/lib/invoice";
import { foreignOf, toAgorot, type InvoiceIssuer, type Order, type OrderDraft } from "@/lib/payment/order";
import type { SendOutcome } from "./types";

const UNIQUE_VIOLATION = "23505";

/**
 * SB1001, SB1002… Easy to guess, so an order number must never give access to anything.
 * PayPal refuses a number it has seen: after restoring an old backup, move `order_numbers` past the last one used.
 */
export async function newOrderId(client?: PoolClient): Promise<string> {
  const sql = "SELECT 'SB' || nextval('order_numbers') AS id";
  const [row] = client ? (await client.query<{ id: string }>(sql)).rows : await query<{ id: string }>(sql);
  return row.id;
}

/** An unpaid order loses its customer after a while, so it can be null. */
export type StoredOrder = Omit<Order, "customer"> & {
  customer: Customer | null;
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  cancelledAt: Date | null;
  invoice: DeliveryStatus;
  /** Yeshinvoice's number and address of the document, when it gave them. */
  invoiceNumber: string | null;
  invoiceUrl: string | null;
  email: DeliveryStatus;
  handedAt: Date | null;
  tracking: string | null;
  /** The e-mail that says "shipped" or "ready". */
  notice: DeliveryStatus;
  /** Hyp's or PayPal's number of the payment. */
  transactionId: string | null;
  /** Settled: the one that went away. See `SettleSecondPaymentResult`. */
  typedTransactionId: string | null;
  secondPayment: (Payment & { outcome: SecondPaymentOutcome | null }) | null;
  refund: RefundStatus;
  refundedAt: Date | null;
  refundHow: RefundHow | null;
  refundTransactionId: string | null;
};

export type OrderRow = {
  id: string;
  status: OrderStatus;
  locale: Locale;
  method: "pickup" | "home";
  pickup_city: string | null;
  country: string;
  items: CartLine[];
  subtotal_agorot: number;
  shipping_agorot: number;
  /** The part of `shipping_agorot` for customs. */
  customs_agorot: number;
  total_agorot: number;
  foreign_amounts: ForeignAmounts | null;
  coupon_id: string | null;
  coupon: Omit<OrderCoupon, "id"> | null;
  customer: Customer | null;
  created_at: Date;
  paid_at: Date | null;
  cancelled_at: Date | null;
  invoice: DeliveryStatus;
  invoice_by: InvoiceIssuer | null;
  invoice_number: string | null;
  invoice_url: string | null;
  email: DeliveryStatus;
  handed_at: Date | null;
  tracking: string | null;
  notice: DeliveryStatus;
  hyp_id: string | null;
  paid_with: PaidWith | "free" | null;
  paypal_capture_id: string | null;
  second_with: PaidWith | null;
  second_id: string | null;
  second_outcome: SecondPaymentOutcome | null;
  typed_id: string | null;
  refund: RefundStatus;
  refund_at: Date | null;
  refund_how: RefundHow | null;
  refund_hyp_id: string | null;
};

/** What is sent to the buyer, each with its column and its `_at`. */
export type Sent = "invoice" | "email" | "notice";

/**
 * Sending takes seconds. Still pending after 5 minutes means the server stopped
 * halfway, so nobody knows whether it went out.
 */
const current = (what: Sent | "refund") =>
  `CASE WHEN ${what} = 'pending' AND ${what}_at < now() - interval '5 minutes'
        THEN 'unknown' ELSE ${what} END`;

export const ORDER_COLUMNS = `id, status, locale, method, pickup_city, country, items, subtotal_agorot,
  shipping_agorot, customs_agorot, total_agorot, foreign_amounts, coupon_id, coupon, customer, created_at, paid_at, cancelled_at,
  ${current("invoice")} AS invoice, ${current("email")} AS email,
  handed_at, tracking, ${current("notice")} AS notice,
  invoice_by, invoice_number, invoice_url, hyp_id, paid_with, paypal_capture_id, second_with, second_id, second_outcome, typed_id, ${current("refund")} AS refund, refund_at, refund_how, refund_hyp_id`;

export function toOrder(row: OrderRow): StoredOrder & { country: string } {
  const cost = row.shipping_agorot / 100;
  const shipping: ShippingChoice =
    row.method === "pickup"
      ? { method: "pickup", pickupCity: row.pickup_city ?? "", cost: 0 }
      : { method: "home", cost, ...(row.customs_agorot ? { customs: row.customs_agorot / 100 } : {}) };
  return {
    id: row.id,
    status: row.status,
    locale: row.locale,
    items: row.items,
    shipping,
    country: row.country,
    subtotal: row.subtotal_agorot / 100,
    total: row.total_agorot / 100,
    foreign: row.foreign_amounts,
    coupon: row.coupon && row.coupon_id ? { id: row.coupon_id, ...row.coupon } : null,
    customer: row.customer,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    cancelledAt: row.cancelled_at,
    invoice: row.invoice,
    invoiceBy: row.invoice_by,
    invoiceNumber: row.invoice_number,
    invoiceUrl: row.invoice_url,
    email: row.email,
    handedAt: row.handed_at,
    tracking: row.tracking,
    notice: row.notice,
    paidWith: row.status === "paid" ? (row.paid_with ?? "hyp") : null,
    transactionId: row.paid_with === "paypal" ? row.paypal_capture_id : row.hyp_id,
    secondPayment: row.second_with && row.second_id ? { with: row.second_with, id: row.second_id, outcome: row.second_outcome } : null,
    typedTransactionId: row.typed_id,
    refund: row.refund,
    refundedAt: row.refund === "refunded" ? row.refund_at : null,
    refundHow: row.refund_how,
    refundTransactionId: row.refund_hyp_id,
  };
}

/** The id has a column of its own, which counts the uses. */
function couponValues({ coupon }: Pick<OrderDraft, "coupon">): [string | null, string | null] {
  if (!coupon) return [null, null];
  const { id, ...kept } = coupon;
  return [id, JSON.stringify(kept)];
}

export async function createOrder(
  order: Order,
  attemptId: string | null,
  consent: Consent,
  client?: PoolClient,
): Promise<void> {
  const { shipping } = order;
  const sql = `INSERT INTO orders (id, attempt_id, locale, method, pickup_city, country, items,
                         subtotal_agorot, shipping_agorot, total_agorot, customer,
                         marketing_accepted, marketing_version, discount_agorot, coupon_id, coupon, invoice_by, customs_agorot)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`;
  const values = [
    order.id,
    attemptId ?? order.id,
    order.locale,
    shipping.method,
    shipping.method === "pickup" ? shipping.pickupCity : null,
    order.customer.country,
    JSON.stringify(order.items),
    toAgorot(order.subtotal),
    toAgorot(shipping.cost),
    toAgorot(order.total),
    JSON.stringify(order.customer),
    consent.accepted,
    consent.version,
    toAgorot(order.coupon?.discount ?? 0),
    ...couponValues(order),
    order.invoiceBy ?? null,
    toAgorot(customsOf(shipping)),
  ];
  await (client ? client.query(sql, values) : query(sql, values));
}

export async function findOrder(id: string) {
  const [row] = await query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1`, [id]);
  return row ? toOrder(row) : null;
}

export async function findLocale(id: string): Promise<Locale | null> {
  const [row] = await query<{ locale: Locale }>("SELECT locale FROM orders WHERE id = $1", [id]);
  return row?.locale ?? null;
}

/** A payment as its provider numbers it: Hyp's transaction, PayPal's capture. */
export type Payment = {
  with: PaidWith;
  id: string;
  /** What PayPal charged, when it was not shekels. */
  foreign?: ForeignAmounts | null;
};

/**
 * "second": the order was already paid, by another payment, and both are kept. A
 * third one has no place on the order: the history keeps its number.
 */
export type Claim = "claimed" | "already" | "second" | "used";

/**
 * Marks an order paid. "claimed" for exactly one caller, however many ask at once
 * or later: that one sends the invoice and the e-mails. "used" = this payment has
 * already paid another order. `silent`: nothing is ever sent.
 */
export async function claimPaid(
  id: string,
  payment: Payment,
  { byHand = false, silent = false } = {},
): Promise<Claim> {
  const history = (client: PoolClient, field: string, value: unknown) =>
    client.query(
      "INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, $2, 'false', $3)",
      [`order:${id}`, field, JSON.stringify(value)],
    );
  // Another tab may have opened a newer PayPal payment at another rate since.
  const keepForeign = async (client: PoolClient) => {
    if (payment.with !== "paypal") return;
    await client.query("UPDATE orders SET foreign_amounts = $2 WHERE id = $1", [id, payment.foreign ? JSON.stringify(payment.foreign) : null]);
  };
  try {
    return await transaction(async (client) => {
      const { rows } = await client.query<{
        status: OrderStatus;
        hyp_id: string | null;
        paypal_capture_id: string | null;
        second_with: PaidWith | null;
        second_id: string | null;
        second_outcome: SecondPaymentOutcome | null;
      }>("SELECT status, hyp_id, paypal_capture_id, second_with, second_id, second_outcome FROM orders WHERE id = $1 FOR UPDATE", [id]);
      const [order] = rows;
      if (!order) return "already";
      const column = payment.with === "hyp" ? "hyp_id" : "paypal_capture_id";
      const isSecond = order.second_with === payment.with && order.second_id === payment.id;
      if (order[column] === payment.id || isSecond) return "already";

      const { rowCount: elsewhere } = await client.query(
        `SELECT 1 FROM orders WHERE id <> $1 AND (${column} = $2 OR (second_with = $3 AND second_id = $2
                                                           AND second_outcome IS DISTINCT FROM 'wrong_number'))`,
        [id, payment.id, payment.with],
      );
      if (elsewhere) return "used";

      if (order.status !== "paid") {
        await client.query(
          `UPDATE orders
              SET status = 'paid', paid_at = now(), paid_with = $2, ${column} = $3,
                  invoice = $4, invoice_at = now(), email = $4, email_at = now()
            WHERE id = $1`,
          [id, payment.with, payment.id, silent ? "skipped" : "pending"],
        );
        await keepForeign(client);
        if (byHand) {
          await client.query("UPDATE orders SET typed_id = $2 WHERE id = $1", [id, payment.id]);
          await history(client, "paid", true);
        }
        return "claimed";
      }
      // A wrong number leaves its place: the history keeps it.
      if (order.second_id === null || order.second_outcome === "wrong_number") {
        await client.query(
          `UPDATE orders SET second_with = $2, second_id = $3, second_outcome = NULL,
                             typed_id = CASE WHEN $4 THEN $3 ELSE typed_id END WHERE id = $1`,
          [id, payment.with, payment.id, byHand],
        );
        await keepForeign(client);
        await history(client, "paidTwice", payment.with);
        return "second";
      }
      // Typed by hand, it is refused. Confirmed by Hyp or PayPal, it is real.
      if (byHand) return "already";
      const { rowCount: known } = await client.query(
        "SELECT 1 FROM shop_history WHERE subject = $1 AND field = 'extraPayment' AND new_value = $2::jsonb",
        [`order:${id}`, JSON.stringify(payment.id)],
      );
      if (!known) await history(client, "extraPayment", payment.id);
      return "second";
    });
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return "used";
    throw error;
  }
}

/** A buyer whose order was cancelled or refunded may buy again. */
const PAID_ORDER_OF_ATTEMPT = `SELECT id FROM orders
  WHERE attempt_id = $1 AND status = 'paid' AND cancelled_at IS NULL AND refund <> 'refunded' LIMIT 1`;

export async function paidOrderOf(attemptId: string | null): Promise<string | null> {
  const [paid] = attemptId ? await query<{ id: string }>(PAID_ORDER_OF_ATTEMPT, [attemptId]) : [];
  return paid?.id ?? null;
}

/** Until the transaction ends, nobody else opens an order of this attempt. Its paid order, if it has one. */
export async function lockAttempt(client: PoolClient, attemptId: string): Promise<string | null> {
  // Two clicks at once would otherwise both find nothing.
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [attemptId]);
  const { rows: [paid] } = await client.query<{ id: string }>(PAID_ORDER_OF_ATTEMPT, [attemptId]);
  return paid?.id ?? null;
}

/**
 * The order a PayPal payment is for. The same attempt with exactly the same content
 * keeps its order, so that opening the card page first leaves no unpaid twin.
 */
export async function orderForAttempt(
  draft: OrderDraft,
  attemptId: string | null,
  consent: Consent,
): Promise<{ paidOrderId: string } | { orderId: string; paypalOrderId: string | null; foreign: ForeignAmounts | null }> {
  return transaction(async (client) => {
    if (attemptId) {
      const paidOrderId = await lockAttempt(client, attemptId);
      if (paidOrderId) return { paidOrderId };
      const { shipping, customer } = draft;
      // One already listed to the shop as unpaid would never be listed again.
      const { rows: same } = await client.query<{ id: string; paypal_order_id: string | null; foreign_amounts: ForeignAmounts | null }>(
        `UPDATE orders SET marketing_accepted = $9, marketing_version = $10
          WHERE id = (SELECT id FROM orders
                       WHERE attempt_id = $1 AND status = 'created' AND reported_at IS NULL
                         AND locale = $2 AND method = $3 AND pickup_city IS NOT DISTINCT FROM $4
                         AND items = $5::jsonb AND shipping_agorot = $6 AND total_agorot = $7
                         AND customer = $8::jsonb
                         AND coupon_id IS NOT DISTINCT FROM $11 AND coupon IS NOT DISTINCT FROM $12::jsonb
                       ORDER BY paypal_order_id IS NULL, created_at DESC LIMIT 1)
          RETURNING id, paypal_order_id, foreign_amounts`,
        [
          attemptId, draft.locale, shipping.method, shipping.method === "pickup" ? shipping.pickupCity : null,
          JSON.stringify(draft.items), toAgorot(shipping.cost), toAgorot(draft.total), JSON.stringify(customer),
          consent.accepted, consent.version, ...couponValues(draft),
        ],
      );
      if (same[0]) return { orderId: same[0].id, paypalOrderId: same[0].paypal_order_id, foreign: same[0].foreign_amounts };
    }
    const order = { ...draft, id: await newOrderId(client) };
    await createOrder(order, attemptId, consent, client);
    return { orderId: order.id, paypalOrderId: null, foreign: null };
  });
}

/**
 * Saves PayPal's number, with the dollars or euros it was asked for, unless another request
 * did it first; returns what is saved. Throws while an earlier payment of the order is unclear.
 */
export async function savePayPalId(
  orderId: string,
  before: string | null,
  created: string,
  foreign: ForeignAmounts | null,
): Promise<{ paypalOrderId: string; foreign: ForeignAmounts | null }> {
  const saved = await transaction(async (client) => {
    // Alone on this order from here, so `beginCapture` comes entirely before or after.
    const { rows: [order] } = await client.query<{ status: OrderStatus; paypal_order_id: string | null; foreign_amounts: ForeignAmounts | null }>(
      "SELECT status, paypal_order_id, foreign_amounts FROM orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    if (order.status === "paid" || order.paypal_order_id !== before) return order;
    const { rowCount: running } = await client.query("SELECT 1 FROM paypal_captures WHERE order_id = $1", [orderId]);
    // Money that arrives late would no longer match the order.
    if (running) throw new Error("a PayPal payment of this order is not clear yet");
    await client.query("UPDATE orders SET paypal_order_id = $2, foreign_amounts = $3 WHERE id = $1", [
      orderId, created, foreign && JSON.stringify(foreign),
    ]);
    return { paypal_order_id: created, foreign_amounts: foreign };
  });
  if (!saved.paypal_order_id) throw new Error("this order was paid meanwhile");
  return { paypalOrderId: saved.paypal_order_id, foreign: saved.foreign_amounts };
}

export async function findByPayPal(paypalOrderId: string) {
  const [row] = await query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE paypal_order_id = $1`, [paypalOrderId]);
  return row ? toOrder(row) : null;
}

/** The PayPal number too: the order may have got a newer one since. */
export type UnclearCapture = { orderId: string; paypalOrderId: string };

/**
 * Asked before PayPal takes any money, and over before PayPal is called. Of two orders
 * of one attempt, however close together, only one passes. "free": `captureId` is kept
 * until `endCapture`. "busy": PayPal may be taking the money of these other payments.
 * "replaced": the order has a newer PayPal payment.
 */
export async function beginCapture(
  orderId: string,
  paypalOrderId: string,
): Promise<{ state: "free"; captureId: string } | { state: "replaced" } | { state: "paid"; orderId: string } | { state: "busy"; unclear: UnclearCapture[] }> {
  return transaction(async (client) => {
    const { rows: [order] } = await client.query<{ attempt_id: string }>("SELECT attempt_id FROM orders WHERE id = $1", [orderId]);
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [order.attempt_id]);
    // In this order: a capture that ends between the two reads has marked its order paid.
    const { rows: busy } = await client.query<UnclearCapture>(
      `SELECT DISTINCT order_id AS "orderId", paypal_captures.paypal_order_id AS "paypalOrderId"
         FROM paypal_captures JOIN orders ON orders.id = order_id
        WHERE attempt_id = $1 AND paypal_captures.paypal_order_id <> $2 AND status <> 'paid'`,
      [order.attempt_id, paypalOrderId],
    );
    if (busy.length) return { state: "busy", unclear: busy };
    const { rows: [paid] } = await client.query<{ id: string }>(PAID_ORDER_OF_ATTEMPT, [order.attempt_id]);
    if (paid) return { state: "paid", orderId: paid.id };
    const { rows: [now] } = await client.query<{ paypal_order_id: string | null }>(
      "SELECT paypal_order_id FROM orders WHERE id = $1 FOR UPDATE",
      [orderId],
    );
    if (now.paypal_order_id !== paypalOrderId) return { state: "replaced" };
    const { rows: [capture] } = await client.query<{ id: string }>(
      "INSERT INTO paypal_captures (order_id, paypal_order_id) VALUES ($1, $2) RETURNING id",
      [orderId, paypalOrderId],
    );
    return { state: "free", captureId: capture.id };
  });
}

/** Only once it is certain whether PayPal took the money. */
export async function endCapture(captureId: string): Promise<void> {
  await query("DELETE FROM paypal_captures WHERE id = $1", [captureId]);
}

/**
 * For a payment that PayPal does not have. A capture asked for in the last
 * minutes may still be on its way: it is left.
 */
export async function endOldCaptures(paypalOrderId: string): Promise<void> {
  await query("DELETE FROM paypal_captures WHERE paypal_order_id = $1 AND at < now() - interval '3 minutes'", [paypalOrderId]);
}

/** Captures that never got a clear answer. Those of an order paid since need no more care. */
export async function unclearCaptures(): Promise<UnclearCapture[]> {
  await query("DELETE FROM paypal_captures USING orders WHERE orders.id = order_id AND status = 'paid'");
  return query<UnclearCapture>(
    `SELECT DISTINCT order_id AS "orderId", paypal_order_id AS "paypalOrderId"
       FROM paypal_captures WHERE at < now() - interval '3 minutes'`,
  );
}

/** PayPal orders of the last days that are not known to be paid. */
export async function openPayPalOrders(): Promise<string[]> {
  const rows = await query<{ paypal_order_id: string }>(
    `SELECT paypal_order_id FROM orders
      WHERE status <> 'paid' AND paypal_order_id IS NOT NULL
        AND created_at BETWEEN now() - interval '4 days' AND now() - interval '10 minutes'
      ORDER BY created_at DESC LIMIT 50`,
  );
  return rows.map((row) => row.paypal_order_id);
}

/** Never touches a paid order. */
export async function markFailed(id: string): Promise<void> {
  await query("UPDATE orders SET status = 'failed' WHERE id = $1 AND status = 'created'", [id]);
}

export async function saveOutcome(
  id: string,
  what: Sent,
  outcome: SendOutcome,
  document: InvoiceDocument | null = null,
): Promise<void> {
  await query(`UPDATE orders SET ${what} = $2, ${what}_at = now() WHERE id = $1`, [id, outcome]);
  if (!document?.number && !document?.url) return;
  await query("UPDATE orders SET invoice_number = $2, invoice_url = $3 WHERE id = $1", [id, document.number, document.url]);
}

/** Reserves one retry; of two requests at once, the second is refused. */
export async function claimRetry(
  id: string,
  what: Sent,
  confirmedNotSent: boolean,
): Promise<{ ok: true; order: Order } | Extract<RetryResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow>(
      `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    const { customer, ...order } = toOrder(rows[0]);
    if (order.status !== "paid") return { ok: false, error: "not_paid" };
    const status = order[what];
    if (!customer || order.cancelledAt || order.refund !== "none" || (status !== "failed" && status !== "unknown")) {
      return { ok: false, error: "not_retryable" };
    }
    if (status === "unknown" && !confirmedNotSent) {
      return { ok: false, error: "confirmation_required" };
    }
    await client.query(`UPDATE orders SET ${what} = 'pending', ${what}_at = now() WHERE id = $1`, [id]);
    return { ok: true, order: { ...order, customer } };
  });
}

/** A page of orders, newest first; one more than `limit` when others follow. */
export async function listOrders(filter: {
  status?: OrderStatus;
  needsAttention?: boolean;
  refunded?: boolean;
  toPrepare?: boolean;
  after?: string;
  limit: number;
}) {
  const rows = await query<OrderRow>(
    `SELECT ${ORDER_COLUMNS} FROM orders
      WHERE ($1::text IS NULL OR status = $1)
        AND (NOT $2 OR (${current("refund")}) = 'unknown'
                    OR (second_id IS NOT NULL AND second_outcome IS NULL AND cancelled_at IS NULL)
                    OR (cancelled_at IS NULL AND refund <> 'refunded'
                         AND ((${current("invoice")}) IN ('failed', 'unknown')
                           OR (${current("email")}) IN ('failed', 'unknown')
                           OR (${current("notice")}) IN ('failed', 'unknown'))))
        AND (NOT $6 OR (status = 'paid' AND handed_at IS NULL AND cancelled_at IS NULL AND refund = 'none'))
        AND (NOT $5 OR refund = 'refunded')
        AND ($3::text IS NULL
             OR (created_at, id) < (SELECT created_at, id FROM orders WHERE id = $3))
      ORDER BY created_at DESC, id DESC
      LIMIT $4`,
    [filter.status ?? null, filter.needsAttention ?? false, filter.after ?? null, filter.limit + 1, filter.refunded ?? false, filter.toPrepare ?? false],
  );
  return rows.map(toOrder);
}

/**
 * When an unpaid order loses its customer, in SQL: after 30 days, but not before
 * the shop has had 7 days to look for it in Hyp, and after 60 days in any case.
 */
export const forgetAfter = (reportedAt: string) =>
  `LEAST(GREATEST(created_at + interval '30 days', ${reportedAt} + interval '7 days'), created_at + interval '60 days')`;

/**
 * Forgets who did not pay; the row stays for the statistics. A payment that Hyp
 * refused is never listed, so it waits for no list. `unlisted`: the shop was never
 * told about these, and one of them may have been paid.
 */
export async function forgetUnpaidCustomers(): Promise<{ count: number; unlisted: number }> {
  const rows = await query<{ unlisted: boolean }>(
    `UPDATE orders SET customer = NULL
      WHERE status <> 'paid' AND customer IS NOT NULL
        AND now() > CASE WHEN status = 'failed' THEN created_at + interval '30 days'
                         ELSE ${forgetAfter("COALESCE(reported_at, 'infinity')")} END
      RETURNING status = 'created' AND reported_at IS NULL AS unlisted`,
  );
  return { count: rows.length, unlisted: rows.filter((row) => row.unlisted).length };
}

/** Marks a paid order as cancelled, or undoes it, with its line in the history. Contacts nobody. */
export async function setCancelled(
  id: string,
  cancelled: boolean,
): Promise<{ ok: true; cancelledAt: Date | null } | Extract<CancelResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<Pick<OrderRow, "status" | "cancelled_at">>(
      "SELECT status, cancelled_at FROM orders WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    const { status, cancelled_at: before } = rows[0];
    if (status !== "paid") return { ok: false, error: "not_paid" };
    if ((before !== null) === cancelled) return { ok: true, cancelledAt: before };

    const { rows: saved } = await client.query<Pick<OrderRow, "cancelled_at">>(
      "UPDATE orders SET cancelled_at = CASE WHEN $2 THEN now() END WHERE id = $1 RETURNING cancelled_at",
      [id, cancelled],
    );
    await client.query(
      `INSERT INTO shop_history (subject, field, old_value, new_value)
       VALUES ($1, 'cancelled', to_jsonb(NOT $2::boolean), to_jsonb($2::boolean))`,
      [`order:${id}`, cancelled],
    );
    return { ok: true, cancelledAt: saved[0].cancelled_at };
  });
}

const handoverHistory = (client: PoolClient, id: string, handed: boolean) =>
  client.query(
    `INSERT INTO shop_history (subject, field, old_value, new_value)
     VALUES ($1, 'handed', to_jsonb(NOT $2::boolean), to_jsonb($2::boolean))`,
    [`order:${id}`, handed],
  );

/** Marks an order shipped, or ready at its pickup point. `notify`: the caller then sends the e-mail. */
export async function claimHandover(
  id: string,
  { tracking, notify }: { tracking: string | null; notify: boolean },
): Promise<{ ok: true; order: Order } | Extract<HandoverResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 FOR UPDATE`, [id]);
    if (!rows[0]) return { ok: false, error: "not_found" };
    const { customer, ...order } = toOrder(rows[0]);
    if (order.status !== "paid") return { ok: false, error: "not_paid" };
    if (!customer || order.cancelledAt || order.refund !== "none") return { ok: false, error: "closed" };
    if (order.handedAt) return { ok: false, error: "already_done" };
    const { rows: saved } = await client.query<Pick<OrderRow, "handed_at" | "tracking">>(
      `UPDATE orders SET handed_at = now(), tracking = $2, notice = $3, notice_at = now()
        WHERE id = $1 RETURNING handed_at, tracking`,
      [id, order.shipping.method === "home" ? tracking : null, notify ? "pending" : "skipped"],
    );
    await handoverHistory(client, id, true);
    return { ok: true, order: { ...order, customer, handedAt: saved[0].handed_at, tracking: saved[0].tracking } };
  });
}

/** Back among the orders to prepare. An e-mail already sent stays sent. */
export async function undoHandover(id: string): Promise<{ ok: true } | Extract<HandoverResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<Pick<OrderRow, "handed_at" | "notice">>(
      `SELECT handed_at, ${current("notice")} AS notice FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    if (rows[0].notice === "pending") return { ok: false, error: "in_progress" };
    if (rows[0].handed_at) {
      await client.query("UPDATE orders SET handed_at = NULL, tracking = NULL, notice = 'not_due', notice_at = NULL WHERE id = $1", [id]);
      await handoverHistory(client, id, false);
    }
    return { ok: true };
  });
}

/** Only digits can be sent to Hyp as a transaction number. */
const TRANSACTION_ID = /^\d+$/;

/**
 * Reserves the one refund of an order, before Hyp is asked. Of several requests,
 * at once or later, a single one is accepted until Hyp has clearly refused it.
 */
export async function claimRefund(
  id: string,
  amount: number,
): Promise<{ ok: true; paidWith: PaidWith; transactionId: string; total: number; cancelOnly: boolean } | Extract<RefundResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow & { refund_doubted: boolean }>(
      `SELECT ${ORDER_COLUMNS}, refund_doubted FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    const order = toOrder(rows[0]);
    const { status, refund, transactionId, paidWith, secondPayment } = order;
    const { total } = foreignOf(order) ?? order;
    if (status !== "paid") return { ok: false, error: "not_paid" };
    // "Refunded" would hide the payment that stays.
    if (secondPayment && !secondPayment.outcome) return { ok: false, error: "paid_twice" };
    if (refund === "refunded") return { ok: false, error: "already_refunded" };
    if (refund === "pending") return { ok: false, error: "in_progress" };
    if (refund === "unknown") return { ok: false, error: "unknown" };
    if (!paidWith || paidWith === "free" || !transactionId || (paidWith === "hyp" && !TRANSACTION_ID.test(transactionId))) return { ok: false, error: "no_transaction" };
    if (amount !== total) return { ok: false, error: "amount_mismatch" };
    await client.query("UPDATE orders SET refund = 'pending', refund_at = now() WHERE id = $1", [id]);
    return { ok: true, paidWith, transactionId, total, cancelOnly: rows[0].refund_doubted };
  });
}

/**
 * Writes down what Hyp or PayPal answered, with a line in the history unless it
 * refused. A refund PayPal has already reported stays one, and has its line.
 */
export async function saveRefund(
  id: string,
  outcome: { refund: "none" | "unknown" } | { refund: "refunded"; how: RefundHow; hypId: string | null },
): Promise<Date> {
  const { how, hypId } = outcome.refund === "refunded" ? outcome : { how: null, hypId: null };
  return transaction(async (client) => {
    const { rows: before } = await client.query<{ refund_at: Date }>(
      `UPDATE orders SET refund_hyp_id = COALESCE($2, refund_hyp_id)
        WHERE id = $1 AND refund = 'refunded' RETURNING refund_at`,
      [id, hypId],
    );
    if (before[0]) return before[0].refund_at;
    const { rows } = await client.query<{ refund_at: Date }>(
      `UPDATE orders SET refund = $2, refund_at = now(), refund_how = $3, refund_hyp_id = $4
        WHERE id = $1 RETURNING refund_at`,
      [id, outcome.refund, how, hypId],
    );
    if (outcome.refund !== "none") {
      await client.query(
        `INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, 'refunded', 'false', $2)`,
        [`order:${id}`, JSON.stringify(outcome.refund === "refunded" ? true : "unknown")],
      );
    }
    return rows[0].refund_at;
  });
}

/** Ends an unknown refund on the owner's word, with its line in the history. */
export async function resolveUnknownRefund(
  id: string,
  saw: RefundSeen,
): Promise<{ ok: true; refundedAt: Date | null } | Extract<ResolveRefundResult, { ok: false }>> {
  const how: RefundHow | null = saw === "nothing" ? null : saw;
  return transaction(async (client) => {
    const { rows } = await client.query<Pick<OrderRow, "refund">>(
      `SELECT ${current("refund")} AS refund FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    if (rows[0].refund !== "unknown") return { ok: false, error: "not_unknown" };
    const { rows: saved } = await client.query<{ refund_at: Date }>(
      `UPDATE orders SET refund = $2, refund_at = now(), refund_how = $3, refund_doubted = true
        WHERE id = $1 RETURNING refund_at`,
      [id, how ? "refunded" : "none", how],
    );
    await client.query(
      `INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, 'refunded', '"unknown"', $2)`,
      [`order:${id}`, JSON.stringify(how !== null)],
    );
    return { ok: true, refundedAt: how ? saved[0].refund_at : null };
  });
}

/**
 * Swaps the two payments when it is the first that goes away. If the owner had sent
 * nothing for a wrong number, the real payment still needs its documents: "failed"
 * brings back the buttons that send them.
 */
async function settle(client: PoolClient, id: string, gone: Payment, outcome: SecondPaymentOutcome): Promise<void> {
  await client.query(
    `UPDATE orders
        SET second_outcome = $4,
            invoice = CASE WHEN first AND $4 = 'wrong_number' AND invoice = 'skipped' THEN 'failed' ELSE invoice END,
            email = CASE WHEN first AND $4 = 'wrong_number' AND email = 'skipped' THEN 'failed' ELSE email END,
            paid_with = CASE WHEN first THEN second_with ELSE paid_with END,
            hyp_id = CASE WHEN NOT first THEN hyp_id WHEN second_with = 'hyp' THEN second_id END,
            paypal_capture_id = CASE WHEN NOT first THEN paypal_capture_id WHEN second_with = 'paypal' THEN second_id END,
            second_with = $2, second_id = $3
       FROM (SELECT second_with <> $2 OR second_id <> $3 AS first FROM orders WHERE id = $1) AS gone
      WHERE id = $1`,
    [id, gone.with, gone.id, outcome],
  );
  await client.query(
    "INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, $2, 'false', $3)",
    [`order:${id}`, outcome === "given_back" ? "givenBack" : "wrongNumber", JSON.stringify(gone.id)],
  );
}

/** Ends an order paid twice on the owner's word. The payment that stays can then be refunded. */
export async function settleSecondPayment(
  id: string,
  { transactionId, outcome }: SettleSecondPaymentRequest,
): Promise<SettleSecondPaymentResult> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 FOR UPDATE`, [id]);
    if (!rows[0]) return { ok: false, error: "not_found" };
    const { paidWith, transactionId: first, secondPayment: second } = toOrder(rows[0]);
    if (!second || !paidWith || paidWith === "free" || !first) return { ok: false, error: "not_paid_twice" };
    if (second.outcome) return { ok: false, error: "already_settled" };
    const gone = [{ with: paidWith, id: first }, second].find((payment) => payment.id === transactionId);
    if (!gone) return { ok: false, error: "unknown_transaction" };
    if (outcome === "wrong_number" && gone.id !== rows[0].typed_id) return { ok: false, error: "payment_is_real" };
    await settle(client, id, gone, outcome);
    return { ok: true };
  });
}

/**
 * PayPal says that this payment was given back in full, wherever that was asked.
 * False when it paid no order of ours.
 */
export async function notePayPalRefund(captureId: string): Promise<boolean> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow>(
      `SELECT ${ORDER_COLUMNS} FROM orders
        WHERE paypal_capture_id = $1 OR (second_with = 'paypal' AND second_id = $1) FOR UPDATE`,
      [captureId],
    );
    if (!rows[0]) return false;
    const { id, refund, transactionId, secondPayment } = toOrder(rows[0]);
    if (secondPayment && !secondPayment.outcome) {
      await settle(client, id, { with: "paypal", id: captureId }, "given_back");
    } else if (transactionId === captureId && refund !== "refunded") {
      await client.query("UPDATE orders SET refund = 'refunded', refund_at = now(), refund_how = 'refunded' WHERE id = $1", [id]);
      await client.query(
        "INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, 'refunded', $2, 'true')",
        [`order:${id}`, refund === "unknown" ? '"unknown"' : "false"],
      );
    }
    return true;
  });
}

/** PayPal payments whose refund has no clear end yet. */
export async function unclearPayPalRefunds(): Promise<string[]> {
  const rows = await query<{ paypal_capture_id: string }>(
    `SELECT paypal_capture_id FROM orders
      WHERE paid_with = 'paypal' AND paypal_capture_id IS NOT NULL
        AND refund IN ('pending', 'unknown') AND refund_at < now() - interval '5 minutes' LIMIT 50`,
  );
  return rows.map((row) => row.paypal_capture_id);
}
