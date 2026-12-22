import "server-only";

import { sendFollowUps } from "./follow-ups";
import { forgetUnpaidCustomers } from "./store";
import { reportUnconfirmed } from "./unconfirmed";

const HOUR_MS = 60 * 60 * 1000;

/** Off unless switched on: an order that looks unpaid may have been paid. */
async function deleteUnpaidCustomers() {
  if (process.env.DELETE_UNPAID_CUSTOMERS !== "on") return;
  const count = await forgetUnpaidCustomers();
  if (count) console.info("[orders] unpaid customers deleted", { count });
}

/** One job failing never stops the others, nor the shop. */
export async function runHourlyJobs(): Promise<void> {
  for (const job of [reportUnconfirmed, sendFollowUps, deleteUnpaidCustomers]) {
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
