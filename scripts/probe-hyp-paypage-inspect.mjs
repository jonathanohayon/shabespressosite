import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envText = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
for (const line of envText.split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const Masof = process.env.HYP_TERMINAL;
const PassP = process.env.HYP_PASSP;
const KEY = process.env.HYP_KEY;
const BASE = process.env.HYP_API_URL || "https://icom.yaad.net/p/";

const params = new URLSearchParams({
  action: "APISign", What: "SIGN",
  KEY, PassP, Masof,
  Amount: "1.00", Info: "probe", Order: `PROBE${Date.now()}`,
  UTF8: "True", UTF8out: "True", Sign: "True", MoreData: "True",
  PageLang: "ENG", Coin: "1", tmp: "1",
  successUrl: "https://shabespresso-2026.vercel.app/en/success",
  cancelUrl: "https://shabespresso-2026.vercel.app/en/cart",
});
const signRes = await fetch(`${BASE}?${params.toString()}`);
const signed = (await signRes.text()).trim();
const payRes = await fetch(`${BASE}?${signed}`);
const html = await payRes.text();

// Pull out the title and any visible form fields
const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "(no title)";
const inputs = [...html.matchAll(/<input[^>]+name="([^"]+)"[^>]*>/gi)].map(m => m[1]);
const forms = [...html.matchAll(/<form[^>]+action="([^"]+)"/gi)].map(m => m[1]);
const langHints = html.match(/lang="[^"]*"/i)?.[0] ?? "(none)";

console.log("title:", title);
console.log("forms (action):", forms);
console.log("inputs:", [...new Set(inputs)]);
console.log("html lang:", langHints);
console.log("---first 600 chars---");
console.log(html.slice(0, 600));
