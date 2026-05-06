import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envText = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
for (const line of envText.split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const { HYP_TERMINAL: Masof, HYP_PASSP: PassP, HYP_KEY: KEY } = process.env;
const BASE = process.env.HYP_API_URL || "https://icom.yaad.net/p/";
const lang = process.argv[2] || "FRA"; // FRA | ENG | HEB

async function sign(tmp) {
  const params = new URLSearchParams({
    action: "APISign", What: "SIGN",
    KEY, PassP, Masof,
    Amount: "1.00", Info: `template-test-${tmp}`,
    Order: `TPL${tmp}-${Date.now()}`,
    UTF8: "True", UTF8out: "True", Sign: "True", MoreData: "True",
    PageLang: lang, Coin: "1", tmp,
    successUrl: "https://shabespresso-2026.vercel.app/fr/success",
    cancelUrl: "https://shabespresso-2026.vercel.app/fr/cart",
  });
  const r = await fetch(`${BASE}?${params.toString()}`);
  const body = (await r.text()).trim();
  if (!body.includes("signature=")) throw new Error(`SIGN failed for tmp=${tmp}: ${body.slice(0,200)}`);
  return `${BASE}?${body}`;
}

console.log(`Templates 0–15 (PageLang=${lang}, Amount=1.00 ILS):\n`);
for (let i = 0; i <= 15; i++) {
  try {
    const url = await sign(String(i));
    console.log(`tmp=${String(i).padStart(2)}  ${url}`);
  } catch (e) {
    console.log(`tmp=${String(i).padStart(2)}  ERROR: ${e.message}`);
  }
}
