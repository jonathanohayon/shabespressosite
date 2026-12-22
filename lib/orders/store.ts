/** The orders table. Amounts are stored in agorot and handed out in shekels. */
import "server-only";

import { randomBytes } from "node:crypto";
import type {
  CancelResult,
  DeliveryStatus,
  OrderStatus,
  RefundHow,
  RefundResult,
  RefundSeen,
  RefundStatus,
  ResolveRefundResult,
  RetryResult,
} from "@/lib/admin/types";
import type { Locale } from "@/config/locales";
import { query, transaction } from "@/lib/db";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import type { Consent } from "@/lib/payment/consent";
import { toAgorot, type Order } from "@/lib/payment/order";
import type { SendOutcome } from "./types";

const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // 32 symbols, no I L O U
const ID_LENGTH = 14; // 70 random bits
const UNIQUE_VIOLATION = "23505";

export function newOrderId(): string {
  return `SB${Array.from(randomBytes(ID_LENGTH), (b) => ID_ALPHABET[b & 31]).join("")}`;
}

/** An unpaid order loses its customer after a while, so it can be null. */
export type StoredOrder = Omit<Order, "customer"> & {
  customer: Customer | null;
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  cancelledAt: Date | null;
  invoice: DeliveryStatus;
  email: DeliveryStatus;
  /** Hyp's number of the payment. */
  transactionId: string | null;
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
  total_agorot: number;
  customer: Customer | null;
  created_at: Date;
  paid_at: Date | null;
  cancelled_at: Date | null;
  invoice: DeliveryStatus;
  email: DeliveryStatus;
  hyp_id: string | null;
  refund: RefundStatus;
  refund_at: Date | null;
  refund_how: RefundHow | null;
  refund_hyp_id: string | null;
};

/**
 * Sending takes seconds. Still pending after 5 minutes means the server stopped
 * halfway, so nobody knows whether it went out.
 */
const current = (what: "invoice" | "email" | "refund") =>
  `CASE WHEN ${what} = 'pending' AND ${what}_at < now() - interval '5 minutes'
        THEN 'unknown' ELSE ${what} END`;

export const ORDER_COLUMNS = `id, status, locale, method, pickup_city, country, items, subtotal_agorot,
  shipping_agorot, total_agorot, customer, created_at, paid_at, cancelled_at,
  ${current("invoice")} AS invoice, ${current("email")} AS email,
  hyp_id, ${current("refund")} AS refund, refund_at, refund_how, refund_hyp_id`;

export function toOrder(row: OrderRow): StoredOrder & { country: string } {
  const cost = row.shipping_agorot / 100;
  const shipping: ShippingChoice =
    row.method === "pickup"
      ? { method: "pickup", pickupCity: row.pickup_city ?? "", cost: 0 }
      : { method: "home", cost };
  return {
    id: row.id,
    status: row.status,
    locale: row.locale,
    items: row.items,
    shipping,
    country: row.country,
    subtotal: row.subtotal_agorot / 100,
    total: row.total_agorot / 100,
    customer: row.customer,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    cancelledAt: row.cancelled_at,
    invoice: row.invoice,
    email: row.email,
    transactionId: row.hyp_id,
    refund: row.refund,
    refundedAt: row.refund === "refunded" ? row.refund_at : null,
    refundHow: row.refund_how,
    refundTransactionId: row.refund_hyp_id,
  };
}

export async function createOrder(
  order: Order,
  attemptId: string | null,
  consent: Consent,
): Promise<void> {
  const { shipping } = order;
  await query(
    `INSERT INTO orders (id, attempt_id, locale, method, pickup_city, country, items,
                         subtotal_agorot, shipping_agorot, total_agorot, customer,
                         marketing_accepted, marketing_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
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
    ],
  );
}

export async function findOrder(id: string) {
  const [row] = await query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1`, [id]);
  return row ? toOrder(row) : null;
}

/**
 * Marks an order paid. "claimed" for exactly one caller, however many ask at once
 * or later: that one sends the invoice and the e-mails. "used" = this Hyp
 * transaction has already paid another order.
 */
export async function claimPaid(id: string, hypId: string): Promise<"claimed" | "already" | "used"> {
  try {
    const rows = await query(
      `UPDATE orders
          SET status = 'paid', paid_at = now(), hyp_id = $2,
              invoice = 'pending', invoice_at = now(), email = 'pending', email_at = now()
        WHERE id = $1 AND status <> 'paid'
        RETURNING id`,
      [id, hypId],
    );
    return rows.length === 1 ? "claimed" : "already";
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return "used";
    throw error;
  }
}

/**
 * Marks an order paid on the owner's word, with its line in the history. Like
 * `claimPaid`, "claimed" for one caller only. With `silent`, nothing is ever sent.
 */
export async function claimRecorded(
  id: string,
  hypId: string,
  silent: boolean,
): Promise<"claimed" | "already" | "used"> {
  try {
    const rows = await query(
      `WITH recorded AS (
         UPDATE orders
            SET status = 'paid', paid_at = now(), hyp_id = $2,
                invoice = $3, invoice_at = now(), email = $3, email_at = now()
          WHERE id = $1 AND status <> 'paid'
          RETURNING id)
       INSERT INTO shop_history (subject, field, old_value, new_value)
       SELECT 'order:' || id, 'paid', 'false', 'true' FROM recorded
       RETURNING id`,
      [id, hypId, silent ? "skipped" : "pending"],
    );
    return rows.length === 1 ? "claimed" : "already";
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return "used";
    throw error;
  }
}

/** Never touches a paid order. */
export async function markFailed(id: string): Promise<void> {
  await query("UPDATE orders SET status = 'failed' WHERE id = $1 AND status = 'created'", [id]);
}

export async function saveOutcome(
  id: string,
  what: "invoice" | "email",
  outcome: SendOutcome,
): Promise<void> {
  await query(`UPDATE orders SET ${what} = $2, ${what}_at = now() WHERE id = $1`, [id, outcome]);
}

/** Reserves one retry; of two requests at once, the second is refused. */
export async function claimRetry(
  id: string,
  what: "invoice" | "email",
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
  after?: string;
  limit: number;
}) {
  const rows = await query<OrderRow>(
    `SELECT ${ORDER_COLUMNS} FROM orders
      WHERE ($1::text IS NULL OR status = $1)
        AND (NOT $2 OR (${current("refund")}) = 'unknown'
                    OR (cancelled_at IS NULL AND refund <> 'refunded'
                         AND ((${current("invoice")}) IN ('failed', 'unknown')
                           OR (${current("email")}) IN ('failed', 'unknown'))))
        AND (NOT $5 OR refund = 'refunded')
        AND ($3::text IS NULL
             OR (created_at, id) < (SELECT created_at, id FROM orders WHERE id = $3))
      ORDER BY created_at DESC, id DESC
      LIMIT $4`,
    [filter.status ?? null, filter.needsAttention ?? false, filter.after ?? null, filter.limit + 1, filter.refunded ?? false],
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

/** Only digits can be sent to Hyp as a transaction number. */
const TRANSACTION_ID = /^\d+$/;

/**
 * Reserves the one refund of an order, before Hyp is asked. Of several requests,
 * at once or later, a single one is accepted until Hyp has clearly refused it.
 */
export async function claimRefund(
  id: string,
  amount: number,
): Promise<{ ok: true; transactionId: string; total: number; cancelOnly: boolean } | Extract<RefundResult, { ok: false }>> {
  return transaction(async (client) => {
    const { rows } = await client.query<OrderRow & { refund_doubted: boolean }>(
      `SELECT ${ORDER_COLUMNS}, refund_doubted FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0]) return { ok: false, error: "not_found" };
    const { status, refund, transactionId, total } = toOrder(rows[0]);
    if (status !== "paid") return { ok: false, error: "not_paid" };
    if (refund === "refunded") return { ok: false, error: "already_refunded" };
    if (refund === "pending") return { ok: false, error: "in_progress" };
    if (refund === "unknown") return { ok: false, error: "unknown" };
    if (!transactionId || !TRANSACTION_ID.test(transactionId)) return { ok: false, error: "no_transaction" };
    if (amount !== total) return { ok: false, error: "amount_mismatch" };
    await client.query("UPDATE orders SET refund = 'pending', refund_at = now() WHERE id = $1", [id]);
    return { ok: true, transactionId, total, cancelOnly: rows[0].refund_doubted };
  });
}

/** Writes down what Hyp answered, with a line in the history unless it refused. */
export async function saveRefund(
  id: string,
  outcome: { refund: "none" | "unknown" } | { refund: "refunded"; how: RefundHow; hypId: string | null },
): Promise<Date> {
  const { how, hypId } = outcome.refund === "refunded" ? outcome : { how: null, hypId: null };
  return transaction(async (client) => {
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
