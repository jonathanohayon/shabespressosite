import { NextResponse } from "next/server";
import { databaseIsUp } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Always 200 while the shop answers; the database is reported, not required. */
export async function GET() {
  return NextResponse.json(
    { ok: true, db: (await databaseIsUp()) ? "up" : "down" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
