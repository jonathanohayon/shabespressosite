import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  FOREIGN_OPEN: { USD: true, EUR: true },
}));

import { query } from "@/lib/db";
import { getRates, updateRates } from "@/lib/orders/rates";
import { captureLogs } from "../unit/payment/helpers";

let logs: string[];
const at = (day: number, hour = 18) => new Date(Date.UTC(2026, 11, day, hour));
const bank = (answer: () => Response | Promise<Response>) => vi.stubGlobal("fetch", vi.fn(async () => answer()));
const publishes = (value: number, day: number) =>
  bank(() => Response.json({ key: "USD", currentExchangeRate: value, unit: 1, lastUpdate: at(day, 13).toISOString() }));
const current = async (now: Date) => (await getRates(now)).USD?.tenThousandths ?? null;

beforeEach(async () => {
  logs = captureLogs();
  await query("DELETE FROM exchange_rates");
});

it("has no dollars before the first rate, then follows the Bank", async () => {
  expect(await current(at(1))).toBeNull();
  publishes(3.333, 1);
  await updateRates(at(1));
  publishes(3.4, 2);
  await updateRates(at(2));
  expect(await current(at(2))).toBe(34000);
  publishes(3.35, 1);
  await updateRates(at(2));
  expect(await current(at(2))).toBe(34000);
});

it("keeps each currency apart: a jump or a silence stops only its own", async () => {
  const bankOf = (rates: Record<string, number | undefined>, day: number) =>
    vi.stubGlobal("fetch", async (url: string) => {
      const key = new URL(url).searchParams.get("key")!;
      if (!rates[key]) return new Response("", { status: 503 });
      return Response.json({ key, currentExchangeRate: rates[key], unit: 1, lastUpdate: at(day, 13).toISOString() });
    });
  const both = async (now: Date) => Object.values(await getRates(now)).map((rate) => rate?.tenThousandths ?? null);
  bankOf({ USD: 3.333, EUR: 3.5651 }, 1);
  await updateRates(at(1));
  expect(await both(at(1))).toEqual([33330, 35651]);
  bankOf({ USD: 5, EUR: 3.6 }, 2);
  await updateRates(at(2));
  expect(await both(at(2))).toEqual([null, 36000]);
  bankOf({ USD: 3.34 }, 3);
  await updateRates(at(3));
  expect(await both(at(3))).toEqual([33400, 36000]);
  expect(await both(at(10, 12))).toEqual([33400, null]);
});

it("keeps the last rate for a week when the Bank does not answer", async () => {
  publishes(3.333, 1);
  await updateRates(at(1));
  for (const answer of [
    () => new Response("", { status: 503 }),
    () => new Response("<html>"),
    () => Promise.reject(new Error("down")),
  ]) {
    bank(answer);
    await updateRates(at(7));
    expect(await current(at(7))).toBe(33330);
  }
  expect(await current(at(9))).toBeNull();
  await updateRates(at(9));
  expect(logs.join()).toContain("over a week old");
  publishes(3.3, 9);
  await updateRates(at(9));
  expect(await current(at(9))).toBe(33000);
});

it("stops the dollars on a jump, until the Bank comes back or a week has passed", async () => {
  publishes(3.333, 1);
  await updateRates(at(1));
  publishes(33.33 / 5, 2);
  await updateRates(at(2));
  expect(await current(at(2))).toBeNull();
  expect(logs.join()).toContain("more than 10 %");
  // Not even an outage brings the old rate back.
  bank(() => new Response("", { status: 503 }));
  await updateRates(at(2));
  expect(await current(at(2))).toBeNull();
  publishes(3.34, 3);
  await updateRates(at(3));
  expect(await current(at(3))).toBe(33400);

  publishes(4, 4);
  await updateRates(at(4));
  expect(await current(at(4))).toBeNull();
  publishes(4.01, 11);
  await updateRates(at(11));
  expect(await current(at(11))).toBe(40100);
});
