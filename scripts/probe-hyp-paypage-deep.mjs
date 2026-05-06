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
const payUrl = `${BASE}?${signed}`;
console.log("Signed URL:", payUrl);
console.log();

// Trace redirects manually
let url = payUrl;
let hop = 0;
while (hop < 5) {
  const res = await fetch(url, { redirect: "manual" });
  console.log(`hop ${hop}: ${res.status}  ${url.slice(0, 100)}...`);
  for (const [k, v] of res.headers.entries()) {
    if (["location", "set-cookie", "content-type"].includes(k.toLowerCase())) {
      console.log(`   ${k}: ${v}`);
    }
  }
  const loc = res.headers.get("location");
  if (!loc) {
    // Final response — decode body in windows-1255 to see real Hebrew
    const buf = await res.arrayBuffer();
    const decoded = new TextDecoder("windows-1255").decode(buf);
    const title = decoded.match(/<title>([^<]*)<\/title>/i)?.[1];
    const h1 = decoded.match(/<h1[^>]*>([^<]*)<\/h1>/i)?.[1];
    const inputs = [...decoded.matchAll(/<input[^>]+name="([^"]+)"/gi)].map(m => m[1]);
    const forms = [...decoded.matchAll(/<form[^>]+action="([^"]+)"/gi)].map(m => m[1]);
    console.log("   title:", title);
    console.log("   h1:", h1);
    console.log("   forms:", forms);
    console.log("   inputs:", [...new Set(inputs)]);
    console.log();
    console.log("--- decoded snippet (windows-1255) ---");
    // Find any meaningful chunk
    const bodyStart = decoded.indexOf("<body");
    console.log(decoded.slice(bodyStart, bodyStart + 1500));
    break;
  }
  url = new URL(loc, url).toString();
  hop++;
}
