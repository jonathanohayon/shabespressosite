import net from "node:net";
import { expect, it } from "vitest";
import { takeAttempts } from "./setup";

it("blocks and records fetch, without leaking the query string", async () => {
  await expect(fetch("https://example.test/p?KEY=x")).rejects.toThrow(/blocked/);
  expect(takeAttempts()).toEqual(["fetch https://example.test"]);
});

it("blocks and records raw sockets", () => {
  expect(() => net.connect(443, "127.0.0.1")).toThrow(/blocked/);
  expect(takeAttempts()).toEqual(["socket"]);
});
