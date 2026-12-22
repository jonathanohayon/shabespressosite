/**
 * Admin sign-in state, held in one signed cookie. The key depends on the e-mail
 * and password hash too, so changing either signs everyone out.
 */
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { isPasswordHash } from "./password";

const SESSION_MS = 12 * 60 * 60 * 1000;
const MIN_KEY_LENGTH = 32;
const KEY_LABEL = "shabespresso/admin-session/v1";

/** __Host-: Secure, this exact host only, never set by a sibling domain. */
export const SESSION_COOKIE = "__Host-admin";

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

export type AdminConfig = { email: string; passwordHash: string; sessionKey: string };

/** null = the admin area is closed: a variable is missing or unusable. */
export function adminConfig(): AdminConfig | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const sessionKey = process.env.ADMIN_SESSION_KEY?.trim();
  if (!email || !passwordHash || !sessionKey) return null;
  if (!isPasswordHash(passwordHash) || sessionKey.length < MIN_KEY_LENGTH) return null;
  return { email, passwordHash, sessionKey };
}

function sign(config: AdminConfig, expires: string): Buffer {
  const key = createHmac("sha256", config.sessionKey)
    .update(JSON.stringify([KEY_LABEL, config.email, config.passwordHash]))
    .digest();
  return createHmac("sha256", key).update(expires).digest();
}

export function newSession(config: AdminConfig, now = Date.now()) {
  const expiresAt = now + SESSION_MS;
  const signature = sign(config, String(expiresAt)).toString("base64url");
  return { value: `${expiresAt}.${signature}`, expiresAt: new Date(expiresAt) };
}

/** Epoch milliseconds, or null when the cookie does not open a session. */
export function readSession(
  cookie: string | undefined,
  config = adminConfig(),
  now = Date.now(),
): { openedAt: number; expiresAt: number } | null {
  const parts = /^(\d{13})\.([\w-]{43})$/.exec(cookie ?? "");
  if (!config || !parts) return null;
  const [, expires, signature] = parts;
  if (!timingSafeEqual(sign(config, expires), Buffer.from(signature, "base64url"))) return null;
  const expiresAt = Number(expires);
  return expiresAt > now ? { openedAt: expiresAt - SESSION_MS, expiresAt } : null;
}
