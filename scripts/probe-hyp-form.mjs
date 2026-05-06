import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envText = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
for (const line of envText.split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const { HYP_TERMINAL: Masof, HYP_PASSP: PassP, HYP_KEY: KEY } = process.env;
const BASE = process.env.HYP_API_URL || "https://icom.yaad.net/p/";

async function sign(tmp) {
  const params = new URLSearchParams({
    action: "APISign", What: "SIGN",
    KEY, PassP, Masof,
    Amount: "1.00", Info: "probe", Order: `PROBE${Date.now()}`,
    UTF8: "True", UTF8out: "True", Sign: "True", MoreData: "True",
    PageLang: "ENG", Coin: "1", tmp,
    successUrl: "https://shabespresso-2026.vercel.app/en/success",
    cancelUrl: "https://shabespresso-2026.vercel.app/en/cart",
  });
  const r = await fetch(`${BASE}?${params.toString()}`);
  return (await r.text()).trim();
}

for (const tmp of ["1", "5", "8", "15"]) {
  const signed = await sign(tmp);
  const r = await fetch(`${BASE}?${signed}`, { redirect: "follow" });
  const buf = await r.arrayBuffer();
  const html = new TextDecoder("windows-1255").decode(buf);
  const inputs = [...new Set([...html.matchAll(/<input[^>]+name="([^"]+)"/gi)].map(m => m[1]))];
  const hasCardField = /credit|card|cardnum|cc[_-]?num|כרטיס/i.test(html);
  const hasGooglePay = /google.?pay|gpay|googlepay/i.test(html);
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
  console.log(`tmp=${tmp}  size=${buf.byteLength}  card-field=${hasCardField}  gpay=${hasGooglePay}`);
  console.log(`  title: ${title}`);
  console.log(`  inputs: ${inputs.slice(0, 12).join(", ")}${inputs.length > 12 ? ` (+${inputs.length-12})` : ""}`);
  console.log();
}
