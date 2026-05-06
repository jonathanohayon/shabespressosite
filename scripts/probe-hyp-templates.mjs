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

if (!Masof || !PassP || !KEY) {
  console.error("Missing HYP_TERMINAL / HYP_PASSP / HYP_KEY");
  process.exit(1);
}

const tmps = [
  undefined, "1", "2", "3", "4", "5", "6", "7", "8", "9", "10",
  "11", "12", "13", "14", "15", "20", "100", "101", "102",
];

async function probe(tmp) {
  const params = new URLSearchParams({
    action: "APISign",
    What: "SIGN",
    KEY, PassP, Masof,
    Amount: "1.00",
    Info: "probe",
    Order: `PROBE${Date.now()}`,
    UTF8: "True", UTF8out: "True",
    Sign: "True", MoreData: "True",
    PageLang: "ENG",
    Coin: "1",
    successUrl: "https://shabespresso-2026.vercel.app/en/success",
    cancelUrl: "https://shabespresso-2026.vercel.app/en/cart",
  });
  if (tmp !== undefined) params.set("tmp", tmp);

  const res = await fetch(`${BASE}?${params.toString()}`);
  const body = (await res.text()).trim();
  const ok = body.includes("signature=");
  return { tmp: tmp ?? "(omitted)", ok, body: body.slice(0, 200) };
}

for (const tmp of tmps) {
  try {
    const r = await probe(tmp);
    const tag = r.ok ? "✓ SIGNED" : "✗";
    console.log(`tmp=${String(r.tmp).padEnd(10)} ${tag}  ${r.body}`);
  } catch (e) {
    console.log(`tmp=${tmp}  ERROR  ${e.message}`);
  }
}
