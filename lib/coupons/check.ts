/** Whether a code may be used now. Only what a buyer may know leaves this file. */
import "server-only";

import type { PoolClient } from "pg";
import { shopDate } from "@/lib/catalog/dates";
import { transaction } from "@/lib/db";
import { codeKey } from "./rules";
import { COUPON_COLUMNS, COUNTED_ORDER, toCoupon, type CouponRow } from "./store";
import type { Coupon, CouponRefusal } from "./types";

const WINDOW_SECONDS = 15 * 60;
const MAX_PER_IP = 10;
/** Slows down guesses spread over many addresses. */
const MAX_TOTAL = 500;
/** Any fixed number no other lock uses. */
const TRIES_LOCK = 7_422_106;

export type CodeRefusal = CouponRefusal | { reason: "too_many_tries"; retryAfterSeconds: number };
export type CodeResult = { ok: true; coupon: Coupon } | ({ ok: false } & CodeRefusal);

/** Never says that a code is switched off or for later: it is "not_valid" like any other. */
function refusalOf(coupon: Coupon | null, now: Date): CouponRefusal | null {
  const today = shopDate(now);
  if (!coupon || !coupon.active || today < coupon.startsOn) return { reason: "not_valid" };
  if (coupon.endsOn !== null && today > coupon.endsOn) return { reason: "expired" };
  if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) return { reason: "used_up" };
  return null;
}

async function usedBy(client: PoolClient, coupon: Coupon, email: string): Promise<boolean> {
  if (!coupon.oncePerCustomer) return false;
  const { rowCount } = await client.query(
    `SELECT 1 FROM orders WHERE coupon_id = $1 AND ${COUNTED_ORDER} AND lower(customer->>'email') = lower($2) LIMIT 1`,
    [coupon.id, email],
  );
  return Boolean(rowCount);
}

/**
 * Looks a typed code up and counts it when it is wrong. After too many wrong ones, even
 * a right one is refused: otherwise the limit would tell which is which.
 */
export async function findCoupon(typed: string, ip: string): Promise<CodeResult> {
  return transaction(async (client) => {
    // One at a time, so parallel guesses cannot all see a count below the limit.
    await client.query("SELECT pg_advisory_xact_lock($1)", [TRIES_LOCK]);
    await client.query("DELETE FROM coupon_tries WHERE at <= now() - make_interval(secs => $1)", [WINDOW_SECONDS]);
    const { rows: [seen] } = await client.query<{ same_ip: number; total: number; wait_ip: number; wait_all: number }>(
      `SELECT count(*) FILTER (WHERE ip = $1)::int AS same_ip, count(*)::int AS total,
              ceil(extract(epoch FROM min(at) FILTER (WHERE ip = $1) - now()) + $2)::int AS wait_ip,
              ceil(extract(epoch FROM min(at) - now()) + $2)::int AS wait_all
         FROM coupon_tries`,
      [ip, WINDOW_SECONDS],
    );
    const wait = seen.same_ip >= MAX_PER_IP ? seen.wait_ip : seen.total >= MAX_TOTAL ? seen.wait_all : null;
    if (wait !== null) return { ok: false, reason: "too_many_tries", retryAfterSeconds: Math.max(1, wait) };

    const { rows: [row] } = await client.query<CouponRow>(
      `SELECT ${COUPON_COLUMNS} FROM coupons WHERE code_key = $1 AND deleted_at IS NULL`,
      [codeKey(typed.slice(0, 100))],
    );
    const coupon = row ? toCoupon(row) : null;
    const refusal = refusalOf(coupon, new Date());
    if (refusal?.reason === "not_valid") await client.query("INSERT INTO coupon_tries (ip) VALUES ($1)", [ip]);
    return refusal || !coupon ? { ok: false, ...(refusal ?? { reason: "not_valid" }) } : { ok: true, coupon };
  });
}

/** For a coupon of one use per customer. Counted as a wrong try: it tells that an address has bought here. */
export async function alreadyUsedBy(coupon: Coupon, email: string, ip: string): Promise<boolean> {
  if (!coupon.oncePerCustomer) return false;
  return transaction(async (client) => {
    const used = await usedBy(client, coupon, email);
    if (used) await client.query("INSERT INTO coupon_tries (ip) VALUES ($1)", [ip]);
    return used;
  });
}

/**
 * For a free order, inside the transaction that places it: until it ends, no other free
 * order can take the last use, nor the same buyer a second one.
 */
export async function holdCoupon(client: PoolClient, id: string, email: string): Promise<CouponRefusal | null> {
  await client.query("SELECT 1 FROM coupons WHERE id = $1 FOR UPDATE", [id]);
  // A second query: the first one's count could date from before its wait.
  const { rows: [row] } = await client.query<CouponRow>(
    `SELECT ${COUPON_COLUMNS} FROM coupons WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  const coupon = row ? toCoupon(row) : null;
  const refusal = refusalOf(coupon, new Date());
  if (refusal || !coupon) return refusal;
  return (await usedBy(client, coupon, email)) ? { reason: "already_used" } : null;
}
