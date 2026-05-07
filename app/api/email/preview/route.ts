import { NextRequest } from "next/server";
import { renderOrderEmail } from "@/lib/email";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";

const SAMPLE_ITEMS: CartLine[] = [
  { product: { id: "soprano", name: "Soprano", price: 350 }, quantity: 1 },
  { product: { id: "tenor", name: "Tenor", price: 450 }, quantity: 2 },
];

const SAMPLE_CUSTOMER: Customer = {
  firstName: "Sarah",
  lastName: "Levi",
  email: "test@example.com",
  phone: "+972 50 123 4567",
  address: "Rehov Yafo 22",
  city: "Jérusalem",
  country: "IL",
  zip: "9100000",
};

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const locale = url.searchParams.get("locale") || "fr";

  const wantsPickup = url.searchParams.get("shipping") === "pickup";
  const shipping: ShippingChoice = wantsPickup
    ? { method: "pickup", pickupCity: "Jerusalem", cost: 0 }
    : { method: "home", cost: 35 };

  const subtotal = SAMPLE_ITEMS.reduce(
    (s, it) => s + it.product.price * it.quantity,
    0,
  );
  const total = subtotal + (shipping.method === "home" ? shipping.cost : 0);

  const { html } = renderOrderEmail({
    customer: SAMPLE_CUSTOMER,
    items: SAMPLE_ITEMS,
    total,
    shipping,
    locale,
    orderId: "SB-PREVIEW-1234",
  });

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
