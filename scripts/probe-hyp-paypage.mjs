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

const tmps = [
  undefined, "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
  "10", "11", "12", "13", "14", "15", "20", "50", "100", "101", "102",
  "200", "1000",
];

async function sign(tmp) {
  const params = new URLSearchParams({
    action: "APISign", What: "SIGN",
    KEY, PassP, Masof,
    Amount: "1.00", Info: "probe", Order: `PROBE${Date.now()}`,
    UTF8: "True", UTF8out: "True", Sign: "True", MoreData: "True",
    PageLang: "ENG", Coin: "1",
    successUrl: "https://shabespresso-2026.vercel.app/en/success",
    cancelUrl: "https://shabespresso-2026.vercel.app/en/cart",
  });
  if (tmp !== undefined) params.set("tmp", tmp);
  const res = await fetch(`${BASE}?${params.toString()}`);
  return (await res.text()).trim();
}

async function fetchPage(signed) {
  const res = await fetch(`${BASE}?${signed}`, { redirect: "follow" });
  const buf = await res.arrayBuffer();
  return { status: res.status, html: new TextDecoder("windows-1255").decode(buf), size: buf.byteLength };
}

const ERR_TEMPLATE = "תבנית לא קיימת";
const ERR_GENERIC = "שגיאה";

for (const tmp of tmps) {
  const signed = await sign(tmp);
  if (!signed.includes("signature=")) {
    console.log(`tmp=${String(tmp ?? "(omitted)").padEnd(10)} SIGN FAILED: ${signed.slice(0,120)}`);
    continue;
  }
  const { status, html, size } = await fetchPage(signed);
  const tmplErr = html.includes(ERR_TEMPLATE);
  const genericErr = html.includes(ERR_GENERIC);
  // Try to find any Hebrew error phrase after שגיאה
  let phrase = "";
  if (genericErr) {
    const i = html.indexOf(ERR_GENERIC);
    phrase = html.slice(i, i + 80).replace(/\s+/g, " ");
  }
  const tag = tmplErr ? "TEMPLATE-ERR" : (genericErr ? `OTHER-ERR` : "no-err");
  console.log(`tmp=${String(tmp ?? "(omitted)").padEnd(10)} status=${status} size=${String(size).padEnd(6)} ${tag}  ${phrase}`);
}
