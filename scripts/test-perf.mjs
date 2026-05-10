import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 3100;
const URL = `http://localhost:${PORT}/fr`;
const PERF_FLOOR = 90;
const A11Y_FLOOR = 95;

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url, { method: "HEAD" });
      if (r.ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`Server did not become ready at ${url}`);
}

async function main() {
  console.log("Building production bundle…");
  await new Promise((resolve, reject) => {
    const p = spawn("npm", ["run", "build"], { stdio: "inherit" });
    p.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`build exit ${c}`))));
  });

  console.log("Starting production server…");
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { stdio: "inherit" });

  try {
    await waitForServer(URL);

    const lighthouse = (await import("lighthouse")).default;
    const chromeLauncher = await import("chrome-launcher");
    const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new"] });

    const result = await lighthouse(URL, {
      port: chrome.port,
      onlyCategories: ["performance", "accessibility"],
      formFactor: "desktop",
      screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
    });

    await chrome.kill();

    const perf = Math.round((result.lhr.categories.performance.score ?? 0) * 100);
    const a11y = Math.round((result.lhr.categories.accessibility.score ?? 0) * 100);

    console.log(`Performance: ${perf}/100 (floor ${PERF_FLOOR})`);
    console.log(`Accessibility: ${a11y}/100 (floor ${A11Y_FLOOR})`);

    if (perf < PERF_FLOOR || a11y < A11Y_FLOOR) {
      process.exitCode = 1;
    }
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
