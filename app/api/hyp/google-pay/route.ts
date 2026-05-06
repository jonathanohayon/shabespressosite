import { NextRequest, NextResponse } from "next/server";
import type { CartLine } from "@/lib/hyp";

const HYP_BASE = process.env.HYP_API_URL || "https://icom.yaad.net/p/";

type Body = {
  walletToken: string;
  total: number;
  items: CartLine[];
  locale?: string;
  customer?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
};

export async function POST(req: NextRequest) {
  const Masof = process.env.HYP_TERMINAL;
  const PassP = process.env.HYP_PASSP;
  if (!Masof || !PassP) {
    return NextResponse.json({ error: "Hyp non configuré" }, { status: 500 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { walletToken, total, items, locale = "fr", customer } = body;

  if (!walletToken) {
    return NextResponse.json({ error: "walletToken manquant" }, { status: 400 });
  }
  if (!items?.length || !total || total <= 0) {
    return NextResponse.json({ error: "Panier invalide" }, { status: 400 });
  }

  const order = `SB${Date.now()}`;
  const info =
    items.map((i) => `${i.product.name} x${i.quantity}`).join(", ").slice(0, 100) ||
    "Shabespresso";

  const params = new URLSearchParams({
    action: "soft",
    Masof,
    PassP,
    Amount: Number(total).toFixed(2),
    Coin: "1",
    Info: info,
    Order: order,
    UTF8: "True",
    UTF8out: "True",
    MoreData: "True",
    Sign: "True",
    PageLang: locale === "he" ? "HEB" : locale === "fr" ? "FRA" : "ENG",
    UserId: "203269535",
    ClientName: customer?.firstName ?? "Client",
    ClientLName: customer?.lastName ?? "Shabespresso",
    email: customer?.email ?? "",
    cell: customer?.phone ?? "",
    WalletToken: walletToken,
  });

  try {
    const res = await fetch(`${HYP_BASE}?${params.toString()}`);
    const raw = (await res.text()).trim();
    const parsed: Record<string, string> = {};
    for (const [k, v] of new URLSearchParams(raw)) parsed[k] = v;

    const ok = parsed["CCode"] === "0";
    return NextResponse.json({
      ok,
      ccode: parsed["CCode"] ?? null,
      transactionId: parsed["Id"] ?? null,
      raw: parsed,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur Hyp";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
