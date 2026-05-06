import { NextRequest, NextResponse } from "next/server";
import {
  createPaymentUrl,
  type CartLine,
  type Customer,
  type ShippingChoice,
} from "@/lib/hyp";

export async function POST(req: NextRequest) {
  try {
    const { items, locale = "fr", total, customer, shipping } =
      (await req.json()) as {
        items: CartLine[];
        locale?: string;
        total: number;
        customer?: Customer;
        shipping?: ShippingChoice;
      };

    if (!items?.length) {
      return NextResponse.json({ error: "Panier vide" }, { status: 400 });
    }
    if (!total || total <= 0) {
      return NextResponse.json({ error: "Montant invalide" }, { status: 400 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
    const url = await createPaymentUrl({
      total,
      items,
      locale,
      baseUrl,
      customer,
      shipping,
    });

    return NextResponse.json({ url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur Hyp";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
