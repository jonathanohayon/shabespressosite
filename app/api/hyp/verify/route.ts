import { NextRequest, NextResponse } from "next/server";
import { verifyPayment } from "@/lib/hyp";

export async function POST(req: NextRequest) {
  try {
    const params = (await req.json()) as Record<string, string>;
    const result = await verifyPayment(params);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur verify";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
