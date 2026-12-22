import { NextResponse } from "next/server";
import { getPublicCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/** Public: prices, fees, cities and banner as they are right now. */
export async function GET() {
  return NextResponse.json(await getPublicCatalog(), { headers: { "Cache-Control": "no-store" } });
}
