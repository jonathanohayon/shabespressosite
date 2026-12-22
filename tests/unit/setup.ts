/**
 * No unit test may reach the network: a stray call could create a real Hyp
 * transaction or a real tax invoice. Any attempt is recorded and fails the
 * test, even when the code under test swallows the error.
 */
import net from "node:net";
import { afterEach, beforeEach, expect, vi } from "vitest";

const attempts: string[] = [];

function block(what: string): never {
  attempts.push(what);
  throw new Error(`Network blocked in unit tests: ${what}`);
}

net.Socket.prototype.connect = function () {
  return block("socket");
} as typeof net.Socket.prototype.connect;

beforeEach(() => {
  attempts.length = 0;
  // Tests that need a provider answer replace this stub with their own.
  vi.stubGlobal("fetch", (input: unknown) => {
    const url = input instanceof Request ? input.url : String(input);
    // Origin only: provider URLs carry credentials in the query string.
    return Promise.resolve().then(() => block(`fetch ${new URL(url).origin}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  const seen = attempts.splice(0);
  expect(seen, "unit tests must not touch the network").toEqual([]);
});

/** For the guard's own test only: returns and clears the recorded attempts. */
export function takeAttempts(): string[] {
  return attempts.splice(0);
}
