/**
 * Postgres access, plain SQL. Every query first makes sure the migrations have
 * run, so a database that was down at start is picked up when it comes back.
 */
import "server-only";

import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { MIGRATIONS } from "./migrations";

/** Any fixed number, the same in every container. */
const MIGRATION_LOCK = 7_422_101;

export class DatabaseUnavailableError extends Error {
  constructor(reason: string) {
    super(`Database unavailable: ${reason}`);
    this.name = "DatabaseUnavailableError";
  }
}

/** Kept on globalThis: development reloads would otherwise leak a pool each time. */
const state = globalThis as typeof globalThis & {
  shopDb?: { url: string; pool: Pool; ready?: Promise<void> };
};

function open() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DatabaseUnavailableError("DATABASE_URL is not set");
  if (state.shopDb?.url !== url) {
    const pool = new Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 3_000,
      statement_timeout: 10_000,
      query_timeout: 12_000,
    });
    // An idle connection that drops would otherwise end the process.
    pool.on("error", () => console.error("[db] idle connection lost"));
    state.shopDb = { url, pool };
  }
  return state.shopDb;
}

async function migrate(pool: Pool): Promise<void> {
  await inTransaction(pool, async (client) => {
    // Released at commit: a second container waits here, then finds nothing to do.
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations");
    const done = new Set(rows.map((row) => row.id));
    for (const { id, sql } of MIGRATIONS) {
      if (done.has(id)) continue;
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [id]);
    }
  });
}

async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch((e: Error) => {
      broken = e;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}

async function ready(): Promise<Pool> {
  const db = open();
  db.ready ??= migrate(db.pool).catch((error: unknown) => {
    db.ready = undefined; // the next query tries again
    throw error;
  });
  await db.ready;
  return db.pool;
}

export async function query<Row extends QueryResultRow>(
  sql: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await (await ready()).query<Row>(sql, values)).rows;
}

/** Commits when `work` resolves, rolls back when it throws. */
export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(await ready(), work);
}

/** For the start of the server and /api/health. Never throws. */
export async function databaseIsUp(): Promise<boolean> {
  try {
    await query("SELECT 1");
    return true;
  } catch (error) {
    // The code only: a message can carry the host and the user name.
    const code = (error as { code?: string }).code;
    console.error("[db] down", { code: code ?? (error as Error).name });
    return false;
  }
}

/** Tests only. */
export async function closeDatabase(): Promise<void> {
  const db = state.shopDb;
  state.shopDb = undefined;
  await db?.pool.end();
}
