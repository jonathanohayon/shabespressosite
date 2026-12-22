/**
 * The Bank of Israel's dollar rate. The last good one is kept in the database, so an
 * outage of the Bank changes nothing for a week. Without a rate to trust, the shop
 * sells in shekels only.
 */
import "server-only";

import { query, transaction } from "@/lib/db";
import { isFresh, isJump, parseDollarRate, type DollarRate } from "@/lib/exchange-rate";

const RATE_URL = "https://www.boi.org.il/PublicApi/GetExchangeRate?key=USD";
const TIMEOUT_MS = 15_000;

type Row = { rate: number; published_at: Date; jumped: boolean };

const fromRow = (row: Row): DollarRate => ({ tenThousandths: row.rate, publishedAt: row.published_at });

/** null = no price in dollars now. Throws when the database is down. */
export async function getDollarRate(now = new Date()): Promise<DollarRate | null> {
  const [row] = await query<Row>("SELECT rate, published_at, jumped FROM dollar_rate");
  if (!row || row.jumped) return null;
  const rate = fromRow(row);
  return isFresh(rate, now) ? rate : null;
}

async function fetchRate(now: Date): Promise<DollarRate | null> {
  try {
    const res = await fetch(RATE_URL, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? parseDollarRate(await res.json(), now) : null;
  } catch {
    return null;
  }
}

/**
 * A rate that jumps stops the dollars at once, and the last good one is kept. They
 * come back when the Bank returns near it, or once it is a week old: a rate the Bank
 * has published for that long is no mistake.
 */
export async function updateDollarRate(now = new Date()): Promise<void> {
  const next = await fetchRate(now);
  if (!next) console.error("[rate] no dollar rate from the Bank of Israel, next try in an hour");
  await transaction(async (client) => {
    const { rows } = await client.query<Row>("SELECT rate, published_at, jumped FROM dollar_rate FOR UPDATE");
    const last = rows[0] ? fromRow(rows[0]) : null;
    if (last && !isFresh(last, now) && !next) console.error("[rate] dollar rate over a week old, no prices in dollars");
    // An older answer can come from a cache of the Bank's.
    if (!next || (last && next.publishedAt < last.publishedAt)) return;
    if (last && isFresh(last, now) && isJump(last, next)) {
      console.error("[rate] the dollar moved by more than 10 %, no prices in dollars", {
        from: last.tenThousandths / 10_000,
        to: next.tenThousandths / 10_000,
      });
      await client.query("UPDATE dollar_rate SET jumped = true");
      return;
    }
    await client.query(
      `INSERT INTO dollar_rate (rate, published_at) VALUES ($1, $2)
       ON CONFLICT (only_row) DO UPDATE SET rate = $1, published_at = $2, jumped = false`,
      [next.tenThousandths, next.publishedAt],
    );
  });
}
