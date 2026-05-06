import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { getProductBySlug } from "@/lib/products";

export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY.includes("VOTRE_CLE")) {
    return NextResponse.json({ error: "Stripe non configuré" }, { status: 500 });
  }

  const { items, locale = "fr" } = await req.json();

  if (!items?.length) {
    return NextResponse.json({ error: "Panier vide" }, { status: 400 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

  const lineItems = items.map(
    ({ product, quantity }: { product: { id: string; name: string; price: number }; quantity: number }) => {
      const details = getProductBySlug(product.id);
      return {
        price_data: {
          currency: "ils",
          product_data: {
            name: product.name,
            ...(details?.description ? { description: details.description } : {}),
          },
          unit_amount: product.price * 100,
        },
        quantity,
      };
    }
  );

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: "payment",
      success_url: `${baseUrl}/${locale}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/${locale}/cart`,
      shipping_address_collection: {
        allowed_countries: ["IL", "FR", "US", "GB", "CA", "BE", "CH"],
      },
      metadata: { locale },
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
