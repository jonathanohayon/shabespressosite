import { readdirSync, readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (jar.value === undefined ? undefined : { value: jar.value }) }),
}));

const signOut = vi.hoisted(() => ({ at: 0 }));
vi.mock("@/lib/admin/sign-out", () => ({
  lastSignOut: async () => signOut.at,
  signOutEverywhere: async () => void (signOut.at = Date.now()),
}));

import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getAdminSession, requireAdmin } from "@/lib/admin";
import { hashPassword, isPasswordHash, passwordMatches } from "@/lib/admin/password";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { adminConfig, newSession, readSession } from "@/lib/admin/session";
import { config as proxyConfig } from "@/proxy";

const HOUR = 3_600_000;
let hash: string;

beforeAll(async () => {
  hash = await hashPassword("a long test password");
});
beforeEach(() => {
  jar.value = undefined;
  signOut.at = 0;
  vi.stubEnv("ADMIN_EMAIL", "owner@example.test");
  vi.stubEnv("ADMIN_PASSWORD_HASH", hash);
  vi.stubEnv("ADMIN_SESSION_KEY", "k".repeat(40));
  vi.stubEnv("DATABASE_URL", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const request = (method: string, headers: Record<string, string> = {}) =>
  new NextRequest("https://shop.test/api/admin/x", {
    method,
    headers: { host: "shop.test", ...headers },
    ...(method === "GET" ? {} : { body: "{}" }),
  });
const OWN = { origin: "https://shop.test" };

describe("password", () => {
  it("matches only the right one, and never repeats a hash", async () => {
    expect(await passwordMatches("a long test password", hash)).toBe(true);
    expect(await passwordMatches("a long test passwore", hash)).toBe(false);
    expect(await passwordMatches("", hash)).toBe(false);
    expect(await hashPassword("a long test password")).not.toBe(hash);
    expect(hash).not.toContain("$");
  });

  it("accepts the two ways of typing an accent", async () => {
    expect(await passwordMatches("cafe\u0301 au lait", await hashPassword("caf\u00e9 au lait"))).toBe(true);
  });

  it.each(["", "plain", "scrypt:1:8:1:a:b"])("refuses the stored value %j", async (stored) => {
    expect(isPasswordHash(stored)).toBe(false);
    expect(await passwordMatches("plain", stored)).toBe(false);
  });
});

describe("session cookie", () => {
  it("lasts 12 hours", () => {
    const now = Date.now();
    const { value } = newSession(adminConfig()!, now);
    expect(readSession(value, adminConfig(), now + 12 * HOUR - 1)).not.toBeNull();
    expect(readSession(value, adminConfig(), now + 12 * HOUR)).toBeNull();
  });

  it("is refused when altered", () => {
    const { value } = newSession(adminConfig()!);
    const [expires, signature] = value.split(".");
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    for (const bad of [
      undefined, "", "x", `${expires}.`, `.${signature}`, `${expires}.${flipped}`,
      `${Number(expires) + HOUR}.${signature}`, `${value}.x`, `${expires}.${"é".repeat(43)}`,
    ]) {
      expect(readSession(bad), String(bad)).toBeNull();
    }
    expect(readSession(value)).not.toBeNull();
  });

  it.each([
    ["ADMIN_SESSION_KEY", "z".repeat(40)],
    ["ADMIN_EMAIL", "other@example.test"],
    ["ADMIN_PASSWORD_HASH", `scrypt:32768:8:1:${"A".repeat(22)}:${"A".repeat(43)}`],
  ])("ends when %s changes", (name, next) => {
    const { value } = newSession(adminConfig()!);
    vi.stubEnv(name, next);
    expect(adminConfig()).not.toBeNull();
    expect(readSession(value)).toBeNull();
  });
});

describe("closed when a variable is missing or unusable", () => {
  it.each([
    ["ADMIN_EMAIL", ""],
    ["ADMIN_PASSWORD_HASH", ""],
    ["ADMIN_PASSWORD_HASH", "my-plain-password"],
    ["ADMIN_SESSION_KEY", ""],
    ["ADMIN_SESSION_KEY", "short"],
  ])("%s=%j", async (name, value) => {
    jar.value = newSession(adminConfig()!).value;
    expect(await getAdminSession()).not.toBeNull();
    vi.stubEnv(name, value);
    expect(await getAdminSession()).toBeNull();
    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");
    const res = await login(request("POST", OWN), undefined);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "login_closed" });
  });
});

it("refuses sign-in when the tries cannot be counted", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await login(request("POST", OWN), undefined);
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ error: "unavailable" });
});

describe("route guard", () => {
  const work = vi.fn<() => Promise<Response>>(async () => adminJson({ done: true }));
  const route = adminRoute<undefined>(work);
  beforeEach(() => work.mockClear());

  const expired = () => newSession(adminConfig()!, Date.now() - 13 * HOUR).value;
  const valid = () => newSession(adminConfig()!).value;

  it.each<[string, string, Record<string, string>, () => string | undefined, number]>([
    ["no cookie, read", "GET", {}, () => undefined, 401],
    ["no cookie, write", "POST", OWN, () => undefined, 401],
    ["forged cookie", "GET", {}, () => `${Date.now() + HOUR}.${"A".repeat(43)}`, 401],
    ["expired cookie", "PUT", OWN, expired, 401],
    ["another site", "PUT", { origin: "https://evil.test" }, valid, 403],
    ["a look-alike host", "PUT", { origin: "https://shop.test.evil.test" }, valid, 403],
    ["another port", "PUT", { origin: "https://shop.test:8443" }, valid, 403],
    ["no origin", "POST", {}, valid, 403],
    ["origin null", "DELETE", { origin: "null" }, valid, 403],
  ])("refuses %s", async (_, method, headers, cookie, status) => {
    jar.value = cookie();
    const res = await route(request(method, { ...headers }), undefined);
    expect(res.status).toBe(status);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(work).not.toHaveBeenCalled();
  });

  it("lets the signed-in admin through, also behind Railway's proxy", async () => {
    jar.value = valid();
    expect((await route(request("GET"), undefined)).status).toBe(200);
    expect((await route(request("PUT", OWN), undefined)).status).toBe(200);
    const proxied = { host: "internal:8080", "x-forwarded-host": "shop.test", ...OWN };
    expect((await route(request("PUT", proxied), undefined)).status).toBe(200);
  });

  it("hides why a request failed", async () => {
    jar.value = valid();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    work.mockRejectedValueOnce(new Error("password=hunter2"));
    const res = await route(request("GET"), undefined);
    expect(res.status).toBe(503);
    expect(JSON.stringify([await res.json(), log.mock.calls])).not.toContain("hunter2");
  });
});

describe("sign-out", () => {
  it("ends the session on the server too", async () => {
    jar.value = newSession(adminConfig()!, Date.now() - 1000).value;
    const res = await logout(request("POST", OWN), undefined);
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toMatch(/^__Host-admin=;.*Max-Age=0/);
    expect(await getAdminSession()).toBeNull(); // a copy of the cookie is dead
    jar.value = newSession(adminConfig()!, Date.now() + 1000).value;
    expect(await getAdminSession()).not.toBeNull();
  });

  it("cannot be forced by someone who is not signed in", async () => {
    expect((await logout(request("POST", OWN), undefined)).status).toBe(204);
    expect(signOut.at).toBe(0);
    expect((await logout(request("POST"), undefined)).status).toBe(403);
  });
});

describe("every admin file is guarded", () => {
  const files = (dir: string, name: string) => {
    try {
      return readdirSync(dir, { recursive: true, encoding: "utf8" })
        .filter((f) => f.split("/").at(-1) === name)
        .map((f) => `${dir}/${f}`);
    } catch {
      return []; // the pages arrive with the front end
    }
  };

  it("routes export only wrapped handlers", () => {
    const routes = files("app/api/admin", "route.ts");
    expect(routes.length).toBeGreaterThan(0);
    for (const file of routes) {
      const open = /\/(login|logout)\/route\.ts$/.test(file);
      const handlers = readFileSync(file, "utf8").match(/export .*\b(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b.*/g)!;
      for (const line of handlers) {
        expect(line, file).toMatch(open ? /= originChecked\(/ : /= adminRoute(<.*>)?\(/);
      }
    }
  });

  it("pages ask for a session", () => {
    for (const file of files("app/admin", "page.tsx")) {
      if (file.endsWith("/login/page.tsx")) continue;
      expect(readFileSync(file, "utf8"), file).toContain("await requireAdmin()");
    }
  });
});

it("stays out of languages and search engines", () => {
  const matcher = new RegExp(`^${proxyConfig.matcher[0]}$`);
  for (const path of ["/admin", "/admin/login", "/admin/orders/1"]) expect(matcher.test(path), path).toBe(false);
  for (const path of ["/", "/fr", "/administration", "/fr/admin"]) expect(matcher.test(path), path).toBe(true);
  expect(JSON.stringify(robots())).toContain('"/admin"');
  expect(JSON.stringify(sitemap())).not.toContain("admin");
});
