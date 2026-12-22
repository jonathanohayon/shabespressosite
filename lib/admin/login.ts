import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { transaction } from "@/lib/db";
import { passwordMatches } from "./password";
import type { AdminConfig } from "./session";

const WINDOW_SECONDS = 15 * 60;
const MAX_PER_IP = 5;
/** Slows down an attack spread over many addresses. */
const MAX_TOTAL = 100;
/** Any fixed number other than the migration lock. */
const LOGIN_LOCK = 7_422_102;

/** Counts this try; the number of seconds to wait when there were too many. */
async function countTry(ip: string): Promise<number | null> {
  return transaction(async (client) => {
    // One at a time, so parallel tries cannot all see a count below the limit.
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOGIN_LOCK]);
    await client.query(
      "DELETE FROM admin_login_attempts WHERE at <= now() - make_interval(secs => $1)",
      [WINDOW_SECONDS],
    );
    const { rows } = await client.query<{ same_ip: number; total: number; wait_ip: number; wait_all: number }>(
      `SELECT count(*) FILTER (WHERE ip = $1)::int AS same_ip,
              count(*)::int AS total,
              ceil(extract(epoch FROM min(at) FILTER (WHERE ip = $1) - now()) + $2)::int AS wait_ip,
              ceil(extract(epoch FROM min(at) - now()) + $2)::int AS wait_all
         FROM admin_login_attempts`,
      [ip, WINDOW_SECONDS],
    );
    const seen = rows[0];
    // A refused try is not recorded, or insisting would push the end away.
    if (seen.same_ip >= MAX_PER_IP) return Math.max(1, seen.wait_ip);
    if (seen.total >= MAX_TOTAL) return Math.max(1, seen.wait_all);
    await client.query("INSERT INTO admin_login_attempts (ip) VALUES ($1)", [ip]);
    return null;
  });
}

const digest = (text: string) => createHash("sha256").update(text).digest();

export type LoginResult =
  | { ok: true }
  | { ok: false; error: "invalid_credentials" }
  | { ok: false; error: "too_many_attempts"; retryAfterSeconds: number };

/** Throws when the database is down: without the limit nobody signs in. */
export async function checkLogin(
  config: AdminConfig,
  ip: string,
  email: string,
  password: string,
): Promise<LoginResult> {
  const wait = await countTry(ip);
  if (wait !== null) return { ok: false, error: "too_many_attempts", retryAfterSeconds: wait };

  // Both are always checked, so neither the reply nor its time says which was wrong.
  const sameEmail = timingSafeEqual(digest(email.trim().toLowerCase()), digest(config.email));
  const samePassword = await passwordMatches(password, config.passwordHash);
  if (!sameEmail || !samePassword) return { ok: false, error: "invalid_credentials" };

  await transaction((client) =>
    client.query("DELETE FROM admin_login_attempts WHERE ip = $1", [ip]),
  );
  return { ok: true };
}
