/**
 * Entry point of the admin area. On a developer's machine, ADMIN_FAKE=1 signs in
 * and serves made-up data.
 */
import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, SESSION_COOKIE } from "./session";
import { adminService } from "./service";
import { lastSignOut } from "./sign-out";
import type { AdminService, AdminSession } from "./types";

/** NODE_ENV is fixed at build time, so a production build cannot turn this on. */
const fakeEnabled = () =>
  process.env.NODE_ENV !== "production" && process.env.ADMIN_FAKE === "1";

/** null = not signed in. Throws when the database is down. */
export async function getAdminSession(): Promise<AdminSession | null> {
  if (fakeEnabled()) return { expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString() };
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session || session.openedAt <= (await lastSignOut())) return null;
  return { expiresAt: new Date(session.expiresAt).toISOString() };
}

/** First line of every /admin page except the login page. */
export async function requireAdmin(): Promise<AdminSession> {
  return (await getAdminSession()) ?? redirect("/admin/login");
}

/** On globalThis: in development, pages and API routes each load their own copy of this file. */
const shared = globalThis as { fakeAdmin?: Promise<AdminService> };

/** Its methods throw when the database is down. */
export async function getAdminService(): Promise<AdminService> {
  if (process.env.NODE_ENV !== "production" && fakeEnabled()) {
    return (shared.fakeAdmin ??= import("./fake").then((m) => m.createFakeAdminService()));
  }
  return adminService;
}
