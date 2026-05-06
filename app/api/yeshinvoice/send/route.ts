import { NextRequest, NextResponse } from "next/server";
import { sendInvoice, type SendInvoiceInput } from "@/lib/yeshinvoice";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SendInvoiceInput;
    if (!body?.items?.length || !body?.customer?.email || !body?.total) {
      return NextResponse.json(
        { ok: false, error: "Données manquantes" },
        { status: 400 },
      );
    }
    const result = await sendInvoice(body);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: "Yeshinvoice a refusé la facture", raw: result.raw },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, pdfUrl: result.pdfUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur facturation";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
