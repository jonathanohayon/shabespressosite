import { readFileSync, writeFileSync } from "node:fs";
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
const payUrl = `${BASE}?${signed}`;

const res = await fetch(payUrl, {
  redirect: "follow",
  headers: {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fr,en;q=0.9,he;q=0.8",
  },
});
const buf = await res.arrayBuffer();
const decoded = new TextDecoder("windows-1255").decode(buf);

writeFileSync("/tmp/hyp-paypage.html", decoded);
console.log("status:", res.status, "size:", buf.byteLength, "→ /tmp/hyp-paypage.html");
console.log();

// Search for Hebrew template-error and other markers
const markers = [
  "תבנית לא קיימת", // template does not exist
  "תבנית",            // template
  "שגיאה",            // error
  "מסוף",             // terminal/masof
  "לא קיים",          // does not exist
  "לא נמצא",          // not found
  "Error",
  "TemplateNotFound",
  "ErrCode",
  "errcode",
  "CCode",
];
for (const m of markers) {
  let idx = 0;
  let found = 0;
  while ((idx = decoded.indexOf(m, idx)) !== -1) {
    found++;
    const ctx = decoded.slice(Math.max(0, idx - 60), idx + 100).replace(/\s+/g, " ");
    console.log(`marker "${m}" @${idx}: …${ctx}…`);
    idx += m.length;
    if (found > 3) break;
  }
  if (found === 0) console.log(`marker "${m}": (none)`);
}
