/** What the admin changed, in the database. Nothing stored = the values in the code. */
import "server-only";

import type { PoolClient } from "pg";
import { changes, settingsErrors } from "@/lib/admin/rules";
import type { AuditEntry, SettingsSaveError, ShopSettings } from "@/lib/admin/types";
import { query, transaction } from "@/lib/db";
import type { Product } from "@/lib/products";
import { baseShop, overrideOf, type Shop } from "./base";
import { parseOverride, parseSettings } from "./parse";
import { overrideErrors, type OverrideError } from "./pricing";
import { seedOverride } from "./seed";
import type { ProductOverride } from "./types";

/** Any fixed number, the same in every container. Saves happen one at a time. */
const SAVE_LOCK = 7_422_103;
const SETTINGS = "settings";
const productKey = (id: string) => `product:${id}`;

type Row = { key: string; value: unknown };

/** Throws when the database is down. */
export async function loadShop(client?: PoolClient): Promise<Shop> {
  const sql = "SELECT key, value FROM shop_values";
  const rows = client ? (await client.query<Row>(sql)).rows : await query<Row>(sql);
  const shop = baseShop(process.env.ORDER_COPY_EMAIL?.trim() || null);
  for (const { key, value } of rows) {
    if (key === SETTINGS) {
      shop.settings = parseSettings(value, shop.settings.customs) ?? shop.settings;
    } else {
      const id = key.slice(productKey("").length);
      const override = parseOverride(value, seedOverride(id));
      if (override) shop.overrides.set(id, override);
    }
  }
  // The last good rate, however old: a fee in dollars must have a price in shekels.
  const dollarSql = "SELECT rate FROM exchange_rates WHERE currency = 'USD'";
  const [dollar] = client ? (await client.query<{ rate: number }>(dollarSql)).rows : await query<{ rate: number }>(dollarSql);
  return dollar ? { ...shop, dollar: dollar.rate } : shop;
}

/** Checks, saves and writes the history together, or does nothing. Returns the errors. */
async function save<T extends object, E>(
  key: string,
  next: T,
  check: (shop: Shop) => { before: T; errors: E[] },
): Promise<E[]> {
  return transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [SAVE_LOCK]);
    const { before, errors } = check(await loadShop(client));
    const changed = changes(before, next);
    if (errors.length || changed.length === 0) return errors;
    await client.query(
      `INSERT INTO shop_values (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [key, JSON.stringify(next)],
    );
    for (const { field, oldValue, newValue } of changed) {
      await client.query(
        "INSERT INTO shop_history (subject, field, old_value, new_value) VALUES ($1, $2, $3, $4)",
        [key, field, JSON.stringify(oldValue), JSON.stringify(newValue)],
      );
    }
    return [];
  });
}

export const saveOverride = (base: Product, next: ProductOverride): Promise<OverrideError[]> =>
  save(productKey(base.id), next, (shop) => ({
    before: overrideOf(shop, base.id),
    errors: overrideErrors(base, next),
  }));

export const saveSettings = (next: ShopSettings): Promise<SettingsSaveError[]> =>
  save(SETTINGS, next, ({ settings }) => ({
    before: settings,
    errors: settingsErrors(next, settings),
  }));

export async function listHistory(limit: number, subject?: string): Promise<AuditEntry[]> {
  const rows = await query<{
    at: Date; subject: string; field: string; old_value: unknown; new_value: unknown;
  }>(
    `SELECT at, subject, field, old_value, new_value FROM shop_history
      WHERE $2::text IS NULL OR subject = $2 ORDER BY id DESC LIMIT $1`,
    [limit, subject ?? null],
  );
  return rows.map(({ at, subject, field, old_value, new_value }) => ({
    at: at.toISOString(),
    subject,
    field,
    oldValue: old_value,
    newValue: new_value,
  }));
}
