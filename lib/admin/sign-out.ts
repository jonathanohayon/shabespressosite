/** Ends sessions on the server, so a copied cookie stops working at sign-out. */
import "server-only";

import { query } from "@/lib/db";

/** Epoch milliseconds, 0 when nobody ever signed out. */
export async function lastSignOut(): Promise<number> {
  const [row] = await query<{ at_ms: string }>("SELECT at_ms FROM admin_sign_out");
  return Number(row?.at_ms ?? 0);
}

export async function signOutEverywhere(now = Date.now()): Promise<void> {
  await query(
    `INSERT INTO admin_sign_out (at_ms) VALUES ($1)
     ON CONFLICT (only_row) DO UPDATE SET at_ms = greatest(admin_sign_out.at_ms, excluded.at_ms)`,
    [now],
  );
}
