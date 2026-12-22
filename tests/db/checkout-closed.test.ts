import { expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import { readRefusal } from "@/lib/payment/checkout-client";
import { create, stubProviders, useFakeEnv } from "../unit/payment/helpers";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  CHECKOUT_OPEN: false,
}));

it("gives no link, records no order and calls nobody while checkout is closed", async () => {
  useFakeEnv();
  const calls = stubProviders();
  const { status, body } = await create();
  expect([status, body]).toEqual([503, { error: "checkout_closed" }]);
  expect(readRefusal(status, body)).toEqual({ kind: "checkout_closed" });
  expect(calls).toEqual({ sign: [], verify: [], invoice: [], email: [] });
  expect(await query("SELECT id FROM orders")).toEqual([]);
});
