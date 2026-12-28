import "server-only";

import type { Days } from "@/lib/admin/range";
import type { Attempts, PaidOrder } from "@/lib/admin/stats";
import { query } from "@/lib/db";
import { ORDER_COLUMNS, toOrder, type OrderRow } from "./store";

/** The shop's calendar day of an instant, as YYYY-MM-DD. */
const shopDay = (column: string) => `to_char(${column} AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM-DD')`;

/** Paid orders, neither cancelled nor refunded, by day of payment, newest first. */
export async function paidOrders({ from, to }: Days): Promise<PaidOrder[]> {
  const rows = await query<OrderRow & { day: string }>(
    `SELECT ${ORDER_COLUMNS}, ${shopDay("paid_at")} AS day FROM orders
      WHERE status = 'paid' AND cancelled_at IS NULL AND refund <> 'refunded' AND ${shopDay("paid_at")} BETWEEN $1 AND $2
      ORDER BY paid_at DESC`,
    [from, to],
  );
  return rows.map((row) => {
    const { total, shipping, items, locale, country, coupon } = toOrder(row);
    return {
      day: row.day,
      total,
      shippingCost: shipping.cost,
      method: shipping.method,
      locale,
      country,
      items: items.map(({ product, quantity }) => ({
        productId: product.id,
        name: product.name,
        unitPrice: product.price,
        quantity,
        discount: (coupon?.shares[product.id] ?? 0) / 100,
      })),
    };
  });
}

/** One per buyer attempt, however many links it made, on the day of its first link. */
export async function countAttempts({ from, to }: Days): Promise<Attempts> {
  const [row] = await query<Attempts>(
    `SELECT count(*) FILTER (WHERE paid)::int AS paid,
            count(*) FILTER (WHERE failed AND NOT paid)::int AS failed,
            count(*) FILTER (WHERE NOT failed AND NOT paid)::int AS "notConfirmed"
       FROM (SELECT min(created_at) AS started,
                    bool_or(status = 'paid') AS paid,
                    bool_or(status = 'failed') AS failed
               FROM orders GROUP BY attempt_id) AS attempts
      WHERE ${shopDay("started")} BETWEEN $1 AND $2`,
    [from, to],
  );
  return row;
}
