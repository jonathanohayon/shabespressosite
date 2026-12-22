import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/admin/login/route";
import { hashPassword } from "@/lib/admin/password";
import { readSession } from "@/lib/admin/session";
import { query } from "@/lib/db";

const EMAIL = "owner@example.test";
const PASSWORD = "a long test password";
let hash: string;

beforeAll(async () => {
  hash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", EMAIL);
  vi.stubEnv("ADMIN_PASSWORD_HASH", hash);
  vi.stubEnv("ADMIN_SESSION_KEY", "k".repeat(40));
  await query("DELETE FROM admin_login_attempts");
});

const attempt = (over: { email?: string; password?: string; ip?: string } = {}) =>
  login(
    new NextRequest("https://shop.test/api/admin/login", {
      method: "POST",
      headers: { origin: "https://shop.test", host: "shop.test", "x-real-ip": over.ip ?? "192.0.2.1" },
      body: JSON.stringify({ email: over.email ?? EMAIL, password: over.password ?? PASSWORD }),
    }),
    undefined,
  );

const statuses = async (tries: Promise<Response>[]) => (await Promise.all(tries)).map((r) => r.status).sort();

describe("sign-in", () => {
  it("opens a 12-hour session, whatever the case of the e-mail", async () => {
    const res = await attempt({ email: " Owner@Example.TEST " });
    expect(res.status).toBe(204);
    const cookie = res.headers.get("set-cookie")!;
    for (const part of ["__Host-admin=", "HttpOnly", "Secure", "SameSite=lax", "Path=/"]) {
      expect(cookie).toContain(part);
    }
    const { expiresAt } = readSession(/__Host-admin=([^;]+)/.exec(cookie)![1])!;
    expect(Math.round((expiresAt - Date.now()) / 3_600_000)).toBe(12);
  });

  it("answers the same for a wrong e-mail and a wrong password", async () => {
    const replies = [await attempt({ email: "x@example.test" }), await attempt({ password: "wrong" })];
    for (const res of replies) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "invalid_credentials" });
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("stops after 5 tries from one address, even sent together", async () => {
    const tries = Array.from({ length: 12 }, () => attempt({ password: "wrong" }));
    expect(await statuses(tries)).toEqual([...Array(5).fill(401), ...Array(7).fill(429)]);

    const blocked = await attempt(); // the right password does not help
    expect(blocked.status).toBe(429);
    const { retryAfterSeconds } = await blocked.json();
    expect(retryAfterSeconds).toBeGreaterThan(890);
    expect(retryAfterSeconds).toBeLessThanOrEqual(900);
    expect((await attempt({ ip: "192.0.2.2" })).status).toBe(204);
  });

  it("opens again after 15 minutes", async () => {
    await statuses(Array.from({ length: 5 }, () => attempt({ password: "wrong" })));
    await query("UPDATE admin_login_attempts SET at = now() - interval '14 minutes 58 seconds'");
    expect((await attempt()).status).toBe(429);
    await query("UPDATE admin_login_attempts SET at = now() - interval '15 minutes'");
    expect((await attempt()).status).toBe(204);
  });

  it("forgets the failed tries of an address that signs in", async () => {
    await statuses(Array.from({ length: 4 }, () => attempt({ password: "wrong" })));
    expect((await attempt()).status).toBe(204);
    expect((await attempt({ password: "wrong" })).status).toBe(401);
  });

  it("limits tries spread over many addresses", async () => {
    await query(
      "INSERT INTO admin_login_attempts (ip) SELECT '198.51.100.' || n FROM generate_series(1, 100) n",
    );
    expect((await attempt({ ip: "192.0.2.9" })).status).toBe(429);
  });
});
