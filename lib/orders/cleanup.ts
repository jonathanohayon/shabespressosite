import "server-only";

import { forgetUnpaidCustomers } from "./store";

const HOUR_MS = 60 * 60 * 1000;

async function run() {
  try {
    const forgotten = await forgetUnpaidCustomers();
    if (forgotten) console.info("[orders] unpaid customers deleted", { count: forgotten });
  } catch (error) {
    console.error("[orders] clean-up failed", { code: (error as { code?: string }).code });
  }
}

/** At start, then every hour: repeating it is harmless and an outage only delays it. */
export function startCleanup(): void {
  void run();
  setInterval(run, HOUR_MS).unref();
}
