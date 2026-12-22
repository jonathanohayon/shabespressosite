import { afterEach, expect, it, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { GET as health } from "@/app/api/health/route";
import { closeDatabase, query, transaction } from "@/lib/db";
import { MIGRATIONS } from "@/lib/db/migrations";

afterEach(() => vi.restoreAllMocks());

const applied = () => query<{ id: string }>("SELECT id FROM schema_migrations ORDER BY id");

it("applies every migration once, also when servers start together", async () => {
  // Separate module instances have separate pools, like separate containers.
  const servers = await Promise.all(
    [1, 2, 3, 4].map(async () => {
      vi.resetModules();
      delete (globalThis as { shopDb?: unknown }).shopDb;
      return import("@/lib/db");
    }),
  );
  const results = await Promise.all(servers.map((server) => {
    delete (globalThis as { shopDb?: unknown }).shopDb;
    return server.query<{ n: number }>("SELECT 1 AS n");
  }));
  expect(results).toEqual(Array(4).fill([{ n: 1 }]));
  expect((await applied()).map((r) => r.id)).toEqual(MIGRATIONS.map((m) => m.id));

  await closeDatabase();
  expect(await applied()).toHaveLength(MIGRATIONS.length);
});

it("rolls back a transaction that throws", async () => {
  await expect(
    transaction(async (client) => {
      await client.query("INSERT INTO admin_login_attempts (ip) VALUES ('gone')");
      throw new Error("stop");
    }),
  ).rejects.toThrow("stop");
  expect(await query("SELECT 1 FROM admin_login_attempts WHERE ip = 'gone'")).toEqual([]);
});

it("reports the database and recovers without a restart", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const good = process.env.DATABASE_URL!;
  expect(await (await health()).json()).toEqual({ ok: true, db: "up" });

  vi.stubEnv("DATABASE_URL", "postgresql://secretuser:secretpass@/nope?host=/tmp/no-such-dir");
  const down = await health();
  expect(down.status).toBe(200);
  expect(await down.json()).toEqual({ ok: true, db: "down" });
  expect(JSON.stringify(errors.mock.calls)).not.toMatch(/secret|no-such-dir/);

  vi.stubEnv("DATABASE_URL", good);
  expect(await (await health()).json()).toEqual({ ok: true, db: "up" });
});
