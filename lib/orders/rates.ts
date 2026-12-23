/**
 * The Bank of Israel's rates. The last good one of each currency is kept in the
 * database, so an outage of the Bank changes nothing for a week. Without a rate to
 * trust, the shop sells in shekels only.
 */
import "server-only";

import { FOREIGN_CURRENCIES, type ForeignCurrency } from "@/config/currencies";
import { FOREIGN_OPEN } from "@/config/payment";
import { query, transaction } from "@/lib/db";
import { isFresh, isJump, parseRate, type ExchangeRate, type Rates } from "@/lib/exchange-rate";

const RATE_URL = "https://www.boi.org.il/PublicApi/GetExchangeRate?key=";
const TIMEOUT_MS = 15_000;

type Row = { currency: ForeignCurrency; rate: number; published_at: Date; jumped: boolean };

const fromRow = (row: Row): ExchangeRate => ({ tenThousandths: row.rate, publishedAt: row.published_at });

/** To show prices, open or closed to payment. null = no rate to trust. Throws when the database is down. */
export async function getDisplayRates(now = new Date()): Promise<Rates> {
  const rates: Rates = { USD: null, EUR: null };
  for (const row of await query<Row>("SELECT currency, rate, published_at, jumped FROM exchange_rates")) {
    const rate = fromRow(row);
    if (!row.jumped && isFresh(rate, now)) rates[row.currency] = rate;
  }
  return rates;
}

/** What may be charged, out of the rates shown: a closed currency has none. */
export const payableRates = (shown: Rates): Rates => ({
  USD: FOREIGN_OPEN.USD ? shown.USD : null,
  EUR: FOREIGN_OPEN.EUR ? shown.EUR : null,
});

/** To charge. null = closed, or no rate to trust. Throws when the database is down. */
export async function getRates(now = new Date()): Promise<Rates> {
  if (!FOREIGN_CURRENCIES.some((currency) => FOREIGN_OPEN[currency])) return { USD: null, EUR: null };
  return payableRates(await getDisplayRates(now));
}

async function fetchRate(currency: ForeignCurrency, now: Date): Promise<ExchangeRate | null> {
  try {
    const res = await fetch(RATE_URL + currency, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? parseRate(await res.json(), currency, now) : null;
  } catch {
    return null;
  }
}

/**
 * A rate that jumps stops its currency at once, and the last good one is kept. The
 * currency comes back when the Bank returns near it, or once it is a week old: a rate
 * the Bank has published for that long is no mistake.
 */
async function updateRate(currency: ForeignCurrency, now: Date): Promise<void> {
  const next = await fetchRate(currency, now);
  if (!next) console.error("[rate] no rate from the Bank of Israel, next try in an hour", { currency });
  await transaction(async (client) => {
    const { rows } = await client.query<Row>(
      "SELECT currency, rate, published_at, jumped FROM exchange_rates WHERE currency = $1 FOR UPDATE",
      [currency],
    );
    const last = rows[0] ? fromRow(rows[0]) : null;
    if (last && !isFresh(last, now) && !next) console.error("[rate] rate over a week old, no prices in it", { currency });
    // An older answer can come from a cache of the Bank's.
    if (!next || (last && next.publishedAt < last.publishedAt)) return;
    if (last && isFresh(last, now) && isJump(last, next)) {
      console.error("[rate] moved by more than 10 %, no prices in it", {
        currency,
        from: last.tenThousandths / 10_000,
        to: next.tenThousandths / 10_000,
      });
      await client.query("UPDATE exchange_rates SET jumped = true WHERE currency = $1", [currency]);
      return;
    }
    await client.query(
      `INSERT INTO exchange_rates (currency, rate, published_at) VALUES ($1, $2, $3)
       ON CONFLICT (currency) DO UPDATE SET rate = $2, published_at = $3, jumped = false`,
      [currency, next.tenThousandths, next.publishedAt],
    );
  });
}

export async function updateRates(now = new Date()): Promise<void> {
  for (const currency of FOREIGN_CURRENCIES) await updateRate(currency, now);
}
