import { NextResponse } from "next/server";
import { refreshShopPages } from "@/lib/catalog/refresh";
import { databaseIsUp } from "@/lib/db";

export const dynamic = "force-dynamic";

let wasUp = false;

/**
 * Always 200 while the shop answers; the database is reported, not required.
 * When the database is reached for the first time, or again after an outage,
 * pages built with the prices in the code are rendered again. The server calls
 * this itself when it starts: see `instrumentation.ts`.
 */
export async function GET() {
  const up = await databaseIsUp();
  if (up && !wasUp) refreshShopPages();
  wasUp = up;
  return NextResponse.json(
    { ok: true, db: up ? "up" : "down" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
