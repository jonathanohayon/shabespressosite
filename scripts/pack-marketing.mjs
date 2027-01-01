/**
 * Encrypts a file of marketing figures into data/marketing.enc, which the site loads when it starts.
 *   MARKETING_FILE_KEY=… node scripts/pack-marketing.mjs figures.json
 * The key is 32 random bytes in base64url; the server needs the same one. Never commit it, nor figures.json.
 */
import { createCipheriv, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync } from "node:zlib";

const key = Buffer.from(process.env.MARKETING_FILE_KEY ?? "", "base64url");
if (key.length !== 32 || !process.argv[2]) throw new Error("MARKETING_FILE_KEY (32 bytes) and a file are needed");

const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const body = Buffer.concat([cipher.update(brotliCompressSync(readFileSync(process.argv[2]))), cipher.final()]);
writeFileSync("data/marketing.enc", Buffer.concat([iv, cipher.getAuthTag(), body]));
