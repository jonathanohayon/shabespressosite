/**
 * The figures that ship with the site, so that the page is not empty before Meta and Wix are connected.
 * This repository is public: they are encrypted, and their key is on the server only.
 * To make the file: `node scripts/pack-marketing.mjs figures.json`.
 */
import "server-only";

import { createDecipheriv } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliDecompress } from "node:zlib";
import { parseMarketingFile } from "./parse";
import { importMarketing, readMarketing, readSources } from "./store";
import type { MarketingFile } from "./types";

const FILE = path.join(process.cwd(), "data", "marketing.enc");
const IV = 12;
const TAG = 16;

/** Throws with another key, or when a single byte was changed. */
export async function unpack(packed: Buffer, key: string): Promise<MarketingFile | null> {
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64url"), packed.subarray(0, IV));
  decipher.setAuthTag(packed.subarray(IV, IV + TAG));
  const plain = Buffer.concat([decipher.update(packed.subarray(IV + TAG)), decipher.final()]);
  return parseMarketingFile(JSON.parse((await promisify(brotliDecompress)(plain)).toString("utf8")));
}

/** Once: figures read later, by hand or from Meta, are never replaced by these. */
export async function loadShippedFigures(packed: () => Promise<Buffer> = () => readFile(FILE)): Promise<void> {
  const key = process.env.MARKETING_FILE_KEY;
  if (!key) return;
  try {
    const file = await unpack(await packed(), key);
    if (!file) throw Object.assign(new Error("Not a file of figures"), { code: "SHIPPED_FILE" });
    const { ads } = await readSources();
    if (ads && ads.readAt >= file.readAt) return;
    await importMarketing(file);
    const stored = await readMarketing();
    console.log("[marketing] shipped figures loaded", { ads: stored.ads.length, adDays: stored.adDays.length, visits: stored.visits.length });
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error("[marketing] shipped figures not loaded", { name, code });
  }
}
