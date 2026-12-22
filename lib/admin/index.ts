/**
 * Entry point of the admin area. Sign-in is real; the data is not there yet. On
 * a developer's machine, ADMIN_FAKE=1 signs in and serves made-up data.
 */
import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, SESSION_COOKIE } from "./session";
import type { AdminService, AdminSession } from "./types";

/** NODE_ENV is fixed at build time, so a production build cannot turn this on. */
const fakeEnabled = () =>
  process.env.NODE_ENV !== "production" && process.env.ADMIN_FAKE === "1";

export class AdminUnavailableError extends Error {
  constructor() {
    super("The admin area is not available");
    this.name = "AdminUnavailableError";
  }
}

/** null = not signed in. */
export async function getAdminSession(): Promise<AdminSession | null> {
  if (fakeEnabled()) return { expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString() };
  const expiresAt = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  return expiresAt && { expiresAt: expiresAt.toISOString() };
}

/** First line of every /admin page except the login page. */
export async function requireAdmin(): Promise<AdminSession> {
  return (await getAdminSession()) ?? redirect("/admin/login");
}

let fake: Promise<AdminService> | undefined;

/** Throws `AdminUnavailableError` when there is no storage to read from. */
export async function getAdminService(): Promise<AdminService> {
  if (process.env.NODE_ENV !== "production" && fakeEnabled()) {
    fake ??= import("./fake").then((m) => m.createFakeAdminService());
    return fake;
  }
  throw new AdminUnavailableError();
}
