import { NextRequest, NextResponse } from "next/server";
import { sendOrderConfirmation, type SendOrderEmailInput } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SendOrderEmailInput;
    if (!body?.customer?.email || !body?.items?.length) {
      return NextResponse.json(
        { ok: false, error: "Données manquantes" },
        { status: 400 },
      );
    }
    const result = await sendOrderConfirmation(body);
    if ("error" in result && result.error) {
      console.error("[email] resend error", result.error);
      return NextResponse.json(
        { ok: false, error: result.error.message },
        { status: 502 },
      );
    }
    console.log("[email] sent", { to: body.customer.email, id: (result as { data?: { id?: string } }).data?.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur email";
    console.error("[email] crash", msg);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
