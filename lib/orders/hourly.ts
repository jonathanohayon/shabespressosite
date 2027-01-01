import "server-only";

import { refreshMarketing } from "@/lib/marketing/refresh";
import { sendFollowUps } from "./follow-ups";
import { checkOpenPayPal } from "./paypal";
import { updateRates } from "./rates";
import { forgetUnpaidCustomers } from "./store";
import { erasesUnpaidCustomers, reportUnconfirmed } from "./unconfirmed";

const HOUR_MS = 60 * 60 * 1000;

async function deleteUnpaidCustomers() {
  if (!erasesUnpaidCustomers()) return;
  const { count, unlisted } = await forgetUnpaidCustomers();
  if (count) console.info("[orders] unpaid customers deleted", { count });
  if (unlisted) console.error("[orders] unpaid customers deleted after 60 days, never listed to the shop", { unlisted });
}

/** One job failing never stops the others, nor the shop. */
export async function runHourlyJobs(): Promise<void> {
  for (const job of [checkOpenPayPal, reportUnconfirmed, sendFollowUps, deleteUnpaidCustomers, updateRates, refreshMarketing]) {
    try {
      await job();
    } catch (error) {
      // The code only: a database message can quote the customer's details.
      console.error(`[orders] ${job.name} failed`, { code: (error as { code?: string }).code });
    }
  }
}

/** At start, then every hour: an outage or a restart only delays the work. */
export function startHourlyJobs(): void {
  void runHourlyJobs();
  setInterval(runHourlyJobs, HOUR_MS).unref();
}
