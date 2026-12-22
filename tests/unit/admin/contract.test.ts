import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { getAdminService, getAdminSession, requireAdmin } from "@/lib/admin";
import { AdminUnavailableError } from "@/lib/admin/errors";
import { createFakeAdminService } from "@/lib/admin/fake";
import { previousDays, resolveRange } from "@/lib/admin/range";
import type { AdminService } from "@/lib/admin/types";
import { NO_OVERRIDE } from "@/lib/catalog/pricing";
import { products } from "@/lib/products";

const NOW = new Date("2026-12-22T12:00:00Z");
const id = products[0].id;

afterEach(() => vi.unstubAllEnvs());

describe("access", () => {
  it.each([
    ["production, even with the fake asked for", "production", "1"],
    ["development without the fake", "development", ""],
  ])("serves nothing made up in %s", async (_, nodeEnv, fake) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("ADMIN_FAKE", fake);
    expect(await getAdminSession()).toBeNull();
    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");
    vi.stubEnv("DATABASE_URL", "");
    const admin = await getAdminService();
    await expect(admin.listOrders()).rejects.toThrow("Database unavailable");
    await expect(admin.getSettings()).rejects.toThrow("Database unavailable");
    await expect(admin.getStats({ preset: "7d" })).rejects.toThrow(AdminUnavailableError);
  });

  it("serves the fake on a developer's machine", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_FAKE", "1");
    expect(await requireAdmin()).toHaveProperty("expiresAt");
    expect(await (await getAdminService()).listProducts()).toHaveLength(products.length);
  });
});

it("resolves ranges with both days included", () => {
  expect(resolveRange({ preset: "today" }, NOW)).toEqual({ from: "2026-12-22", to: "2026-12-22" });
  expect(resolveRange({ preset: "7d" }, NOW)).toEqual({ from: "2026-12-16", to: "2026-12-22" });
  expect(previousDays({ from: "2026-12-16", to: "2026-12-22" })).toEqual({ from: "2026-12-09", to: "2026-12-15" });
  expect(previousDays({ from: "2026-12-22", to: "2026-12-22" })).toEqual({ from: "2026-12-21", to: "2026-12-21" });
  expect(resolveRange({ preset: "custom", from: "2026-12-02", to: "2026-12-01" })).toBeNull();
  expect(resolveRange({ preset: "custom", from: "2020-01-01", to: "2026-12-01" })).toBeNull();
});

describe("fake service", () => {
  let admin: AdminService;
  beforeEach(() => {
    admin = createFakeAdminService(() => NOW);
  });

  it("saves a valid change, records it, and refuses an invalid one", async () => {
    const sale = { price: 250, startsOn: null, endsOn: null };
    expect(await admin.saveProduct(id, { ...NO_OVERRIDE, sale })).toMatchObject({
      ok: true, value: { current: { price: 250, regularPrice: 295, sale } },
    });
    expect(await admin.listAudit()).toEqual([
      { at: NOW.toISOString(), subject: `product:${id}`, field: "sale", oldValue: null, newValue: sale },
    ]);
    expect(await admin.saveProduct(id, { ...NO_OVERRIDE, price: 0 })).toEqual({
      ok: false, errors: ["invalid_price"],
    });
    expect(await admin.saveProduct("nope", NO_OVERRIDE)).toEqual({ ok: false, errors: ["unknown_product"] });
    expect(await admin.listAudit()).toHaveLength(1);
  });

  it("checks settings", async () => {
    const settings = await admin.getSettings();
    expect(await admin.saveSettings({
      ...settings,
      delivery: { israel: -1, international: 75 },
      orderCopyEmail: "nope",
      banner: { enabled: true, text: { fr: "Bonjour", en: "", he: "" } },
    })).toEqual({
      ok: false,
      errors: ["invalid_delivery_fee", "invalid_order_copy_email", "invalid_banner"],
    });
    expect(await admin.getSettings()).toEqual(settings);
  });

  it("pages through every order once", async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await admin.listOrders({ cursor });
      seen.push(...page.orders.map((o) => o.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen).toHaveLength(60);
    expect(new Set(seen).size).toBe(60);
  });

  it("asks for confirmation before retrying an invoice that may exist", async () => {
    const { orders } = await admin.listOrders({ needsAttention: true });
    const unknown = orders.find((o) => o.invoice === "unknown")!;
    const failed = orders.find((o) => o.invoice === "failed")!;
    expect(await admin.retry(unknown.id, { what: "invoice" })).toEqual({
      ok: false, error: "confirmation_required",
    });
    expect(await admin.retry(unknown.id, { what: "invoice", confirmedNotSent: true })).toMatchObject({ ok: true });
    expect(await admin.retry(failed.id, { what: "invoice" })).toMatchObject({ ok: true });
    expect(await admin.retry(failed.id, { what: "invoice" })).toEqual({ ok: false, error: "not_retryable" });
  });

  it.each(["current", "previous"] as const)("gives %s statistics that add up", async (period) => {
    const stats = (await admin.getStats({ preset: "30d" }))![period];
    const sum = (rows: { revenue: number }[]) => rows.reduce((s, r) => s + r.revenue, 0);
    expect(stats.perDay).toHaveLength(30);
    expect(stats.revenue).toBeGreaterThan(0);
    for (const rows of [stats.perDay, stats.byMethod, stats.byLocale, stats.byCountry]) {
      expect(sum(rows)).toBe(stats.revenue);
    }
    expect(sum(stats.byProduct) + stats.deliveryRevenue).toBe(stats.revenue);
    const { attempts, paid, failed, notConfirmed, conversion } = stats.funnel;
    expect(paid + failed + notConfirmed).toBe(attempts);
    expect(conversion).toBe(paid / attempts);
  });
});
