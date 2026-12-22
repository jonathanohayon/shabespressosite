/**
 * The item list Hyp can show on its payment page (`Pritim` + `heshDesc`):
 * [code~description~quantity~unit price], one bracket per line.
 *
 * Hyp refuses the payment when the lines do not add up to `Amount`, so the list
 * is built from the server-priced order and left out if it ever disagrees.
 */

import type { Locale } from "@/config/locales";
import { toAgorot, type OrderDraft } from "./order";

const DELIVERY: Record<Locale, string> = { fr: "Livraison", en: "Delivery", he: "משלוח" };
const MAX_DESCRIPTION = 80;

/** `~`, `[` and `]` are the format's own separators. */
function description(text: string): string {
  const safe = text.replace(/[~[\]\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
  return Array.from(safe).slice(0, MAX_DESCRIPTION).join("").trim() || "-";
}

export function hypItemList({
  items,
  shipping,
  total,
  locale,
}: Pick<OrderDraft, "items" | "shipping" | "total" | "locale">): string | null {
  const lines = items.map(({ product, quantity }) => ({
    text: product.name,
    quantity,
    price: product.price,
  }));
  if (shipping.cost > 0) lines.push({ text: DELIVERY[locale], quantity: 1, price: shipping.cost });

  const sum = lines.reduce((s, l) => s + toAgorot(l.price) * l.quantity, 0);
  if (sum !== toAgorot(total)) return null;
  return lines
    .map((l) => `[0~${description(l.text)}~${l.quantity}~${toAgorot(l.price) / 100}]`)
    .join("");
}
