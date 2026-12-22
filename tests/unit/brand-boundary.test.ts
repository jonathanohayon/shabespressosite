import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const source = (file: string) => readFileSync(file, "utf8");

// The build is what rejects a client import; these tests keep its two
// conditions in place.
it("keeps the server addresses behind the server-only guard", () => {
  const brand = source("config/brand.ts");
  expect(brand).toMatch(/^import "server-only";$/m);
  expect(brand).toContain("RAILWAY_PUBLIC_DOMAIN");
});

it("keeps the browser-safe identity free of environment and imports", () => {
  const identity = source("config/identity.ts");
  expect(identity).toContain("export const BRAND");
  expect(identity).not.toMatch(/process\.env|^import /m);
});
