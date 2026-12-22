import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { CONSENT_VERSION, CONSENT_WORDINGS } from "@/config/marketing-consent";

/**
 * Orders point to these texts as what the buyer agreed to. If this test fails,
 * put the old text back and add a new version instead.
 */
const PUBLISHED: Record<string, string> = {
  "2026-12-22": "18a3952f867bda60",
};

it("never changes a published wording", () => {
  const hashes = Object.entries(CONSENT_WORDINGS).map(([version, { fr, en, he }]) => [
    version,
    createHash("sha256").update([fr, en, he].join("\n")).digest("hex").slice(0, 16),
  ]);
  expect(Object.fromEntries(hashes)).toEqual(PUBLISHED);
  expect(PUBLISHED).toHaveProperty(CONSENT_VERSION);
});
