/** The shop's coupons, in the database. Every change has its lines in the history. */
import "server-only";

import type { PoolClient } from "pg";
import { changes } from "@/lib/admin/rules";
import type { SaveResult } from "@/lib/admin/types";
import { query, transaction } from "@/lib/db";
import { products } from "@/lib/products";
import { codeKey, couponErrors } from "./rules";
import type { Coupon, CouponInput, CouponSaveError } from "./types";

/** Any fixed number no other lock uses. Coupons are saved one at a time. */
const COUPON_LOCK = 7_422_105;

export type CouponRow = {
  id: string;
  code: string;
  name: string;
  type: Coupon["type"];
  value: number;
  free_quantity: number | null;
  product_id: string | null;
  minimum_subtotal: number | null;
  once_per_order: boolean;
  starts_on: string;
  ends_on: string | null;
  max_uses: number | null;
  once_per_customer: boolean;
  active: boolean;
  uses: number;
};

/** An order that counts as a use, in SQL. */
export const COUNTED_ORDER = "status = 'paid' AND cancelled_at IS NULL AND refund <> 'refunded'";

/** Counted each time, so that no counter can drift from the orders. */
export const COUPON_COLUMNS = `id, code, name, type, value, free_quantity, product_id, minimum_subtotal, once_per_order, starts_on, ends_on,
  max_uses, once_per_customer, active,
  (SELECT count(*)::int FROM orders
    WHERE coupon_id = coupons.id AND ${COUNTED_ORDER}) AS uses`;

/** The fields in the order of `parseCoupon`: the form compares JSON text. */
export const toCoupon = (row: CouponRow): Coupon => ({
  id: row.id,
  code: row.code,
  name: row.name,
  type: row.type,
  value: row.value,
  freeQuantity: row.free_quantity,
  productId: row.product_id,
  minimumSubtotal: row.minimum_subtotal,
  oncePerOrder: row.once_per_order,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  maxUses: row.max_uses,
  oncePerCustomer: row.once_per_customer,
  active: row.active,
  uses: row.uses,
});

const isId = (id: string) => /^[1-9]\d{0,17}$/.test(id);

/** Newest first, without the deleted ones. */
export async function listCoupons(): Promise<Coupon[]> {
  return (await query<CouponRow>(`SELECT ${COUPON_COLUMNS} FROM coupons WHERE deleted_at IS NULL ORDER BY id DESC`)).map(toCoupon);
}

async function find(client: PoolClient, id: string): Promise<Coupon | null> {
  if (!isId(id)) return null;
  const { rows } = await client.query<CouponRow>(`SELECT ${COUPON_COLUMNS} FROM coupons WHERE id = $1 AND deleted_at IS NULL`, [id]);
  return rows[0] ? toCoupon(rows[0]) : null;
}

/** One save at a time, so two coupons cannot take the same code, nor two changes cross. */
const alone = <T>(work: (client: PoolClient) => Promise<T>): Promise<T> =>
  transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [COUPON_LOCK]);
    return work(client);
  });

const history = (client: PoolClient, id: string, field: string, oldValue: unknown, newValue: unknown) =>
  client.query("INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, $2, $3, $4)", [
    `coupon:${id}`, field, JSON.stringify(oldValue), JSON.stringify(newValue),
  ]);

/** `id` null = a new one, active at once. */
export async function saveCoupon(id: string | null, input: CouponInput): Promise<SaveResult<Coupon, CouponSaveError>> {
  return alone(async (client) => {
    const before = id === null ? null : await find(client, id);
    if (id !== null && !before) return { ok: false, errors: ["unknown_coupon"] };
    const errors = couponErrors(input, products.map((product) => product.id));
    const { rowCount: taken } = await client.query(
      "SELECT 1 FROM coupons WHERE code_key = $1 AND deleted_at IS NULL AND id IS DISTINCT FROM $2",
      [codeKey(input.code), id],
    );
    if (taken) errors.push("code_taken");
    if (errors.length) return { ok: false, errors };

    const values = [
      input.code, codeKey(input.code), input.name, input.type, input.value, input.productId, input.minimumSubtotal,
      input.oncePerOrder, input.startsOn, input.endsOn, input.maxUses, input.oncePerCustomer,
      input.freeQuantity,
    ];
    if (before) {
      await client.query(
        `UPDATE coupons SET code = $2, code_key = $3, name = $4, type = $5, value = $6, product_id = $7, minimum_subtotal = $8,
                once_per_order = $9, starts_on = $10, ends_on = $11, max_uses = $12, once_per_customer = $13, free_quantity = $14 WHERE id = $1`,
        [before.id, ...values],
      );
      // `before` holds more fields than the form: only those of the form are compared.
      for (const { field, oldValue, newValue } of changes<CouponInput>(before, input)) {
        await history(client, before.id, field, oldValue, newValue);
      }
      return { ok: true, value: { ...before, ...input } };
    }
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO coupons (code, code_key, name, type, value, product_id, minimum_subtotal,
                            once_per_order, starts_on, ends_on, max_uses, once_per_customer, free_quantity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      values,
    );
    await history(client, rows[0].id, "created", null, input);
    return { ok: true, value: { id: rows[0].id, ...input, active: true, uses: 0 } };
  });
}

/** Doing it twice is harmless. null = no such coupon. */
export async function setCouponActive(id: string, active: boolean): Promise<Coupon | null> {
  return alone(async (client) => {
    const coupon = await find(client, id);
    if (!coupon || coupon.active === active) return coupon;
    await client.query("UPDATE coupons SET active = $2 WHERE id = $1", [id, active]);
    await history(client, id, "active", coupon.active, active);
    return { ...coupon, active };
  });
}

/** Frees its code. The row stays: orders name it. False = no such coupon. */
export async function deleteCoupon(id: string): Promise<boolean> {
  return alone(async (client) => {
    const coupon = await find(client, id);
    if (!coupon) return false;
    await client.query("UPDATE coupons SET deleted_at = now() WHERE id = $1", [id]);
    await history(client, id, "deleted", coupon.code, true);
    return true;
  });
}
