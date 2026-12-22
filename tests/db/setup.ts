/** Each test file gets its own empty database. The network stays blocked. */
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { closeDatabase } from "@/lib/db";

// The tests buy things whether or not the real shop is open.
vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  ONLINE_PAYMENT_OPEN: true,
}));

const socket = process.env.TEST_PG_SOCKET;
if (!socket) throw new Error("Run these tests with: npm run test:db");

const name = `t_${randomBytes(6).toString("hex")}`;
const url = `postgresql://test@/${name}?host=${encodeURIComponent(socket)}`;

beforeAll(async () => {
  const client = new Client({ host: socket, user: "test", database: "postgres" });
  await client.connect();
  await client.query(`CREATE DATABASE ${name}`);
  await client.end();
});

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", url);
  vi.stubGlobal("fetch", async () => {
    throw new Error("Network blocked in database tests");
  });
});

afterAll(closeDatabase);
