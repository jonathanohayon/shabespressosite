/** What a tax invoice says was sold, the same whoever issues it. Pure. */

import type { Locale } from "@/config/locales";
import type { ShippingChoice } from "@/lib/hyp";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import { toAgorot, type Order } from "@/lib/payment/order";

const SHIPPING_LABEL: Record<Locale, string> = { fr: "Livraison", en: "Shipping", he: "משלוח" };
const WITH_CUSTOMS: Record<Locale, string> = { fr: "Livraison et frais de douane", en: "Shipping and customs fees", he: "משלוח ומכס" };

export const customsOf = (shipping: ShippingChoice): number => (shipping.method === "home" ? (shipping.customs ?? 0) : 0);

export const shippingLabel = ({ shipping, locale }: Pick<Order, "shipping" | "locale">): string =>
  (customsOf(shipping) ? WITH_CUSTOMS : SHIPPING_LABEL)[locale];

const COUPON_LABEL: Record<Locale, string> = { fr: "code promo", en: "coupon", he: "קופון" };

export type InvoiceLine = { name: string; sku: string; quantity: number; price: number };

/**
 * The machines at the price paid: the coupon is taken off each line, not written as a line
 * of its own. A discount that does not divide by the quantity makes two lines, one
 * hundredth apart, so that quantity × price adds up to exactly what was charged.
 */
export function machineLines(order: Order, foreign: ForeignAmounts | null): InvoiceLine[] {
  const { coupon, locale } = order;
  const shares = (foreign ? foreign.shares : coupon?.shares) ?? {};
  return order.items.flatMap(({ product, quantity }) => {
    const { id: sku } = product;
    const price = foreign ? foreign.unitPrices[sku] : product.price;
    const share = shares[sku] ?? 0;
    if (!coupon || !share) return [{ name: product.name, sku, quantity, price }];
    const name = `${product.name} (${COUPON_LABEL[locale]} ${coupon.code})`;
    const paid = toAgorot(price) * quantity - share;
    const unit = Math.floor(paid / quantity);
    const dearer = paid - unit * quantity;
    return [
      { name, sku, quantity: quantity - dearer, price: unit / 100 },
      ...(dearer ? [{ name, sku, quantity: dearer, price: (unit + 1) / 100 }] : []),
    ];
  });
}

/**
 * Hyp's `heshDesc`: [code~description~quantity~price with VAT]. Hyp refuses the PAYMENT when the
 * lines do not add up to its amount, and does not say whether a price may have decimals:
 * unless every price is a whole, positive one, the order is a single line at its total.
 */
export function hypInvoiceLines(order: Order): string {
  const { shipping, total } = order;
  const lines = machineLines(order, null).map(({ name, quantity, price }) => ({ name, quantity, price }));
  if (shipping.method === "home" && shipping.cost > 0) {
    lines.push({ name: shippingLabel(order), quantity: 1, price: shipping.cost });
  }
  const whole =
    lines.every(({ price }) => Number.isInteger(price) && price > 0) &&
    lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0) === total;
  const written = whole
    ? lines
    : [{ name: lines.map(({ name, quantity }) => `${name} x${quantity}`).join(", "), quantity: 1, price: total }];
  return written.map(({ name, quantity, price }) => `[0~${name.replace(/[[\]~]/g, " ")}~${quantity}~${price}]`).join("");
}
