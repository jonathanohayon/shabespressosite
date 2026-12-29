import { describe, expect, it } from "vitest";
import { baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { customsFee, isCustomsRate } from "@/lib/catalog/customs";
import { dollarsToShekels } from "@/lib/catalog/pricing";
import { toForeign } from "@/lib/exchange-rate";
import { hypInvoiceLines } from "@/lib/invoice-lines";
import { buildOrderDraft, type Order } from "@/lib/payment/order";
import { renderOrderEmail } from "@/lib/email/render";
import type { Coupon } from "@/lib/coupons/types";
import { getProductBySlug } from "@/lib/products";
import { checkout, customer } from "../payment/helpers";

const baryton = getProductBySlug("baryton-shabespresso")!;
const soprano = getProductBySlug("soprano-shabespresso")!;
const shop = baseShop();
shop.dollar = 33_270;
shop.settings.customs = [{ country: "FR", duty: 2.7, vat: 20 }, { country: "US", duty: 10, vat: 0 }];
const catalog = toPublicCatalog(shop);
const FEE = 329; // $99 at 3.327
const order = (country: string, items: [string, number][], coupon?: Coupon, currency?: string) => {
  const result = buildOrderDraft(
    { ...checkout(), items: items.map(([id, quantity]) => ({ id, quantity })), customer: { ...customer, zip: "1", phone: "0501234567" }, shipping: { method: "home", country }, currency },
    catalog,
    { USD: { tenThousandths: 33_270, publishedAt: new Date() }, EUR: null },
    coupon ?? null,
  );
  if (!result.ok) throw new Error(result.problem.error);
  return result.draft;
};
const coupon = (over: Partial<Coupon>) =>
  ({ id: "1", code: "X", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false, ...over }) as Coupon;

it("keeps a fee in dollars whole for a buyer in dollars, at any rate", () => {
  for (let rate = 25_000; rate < 45_000; rate += 7) {
    expect(toForeign(dollarsToShekels(99, rate), { tenThousandths: rate })).toBe(99);
  }
  expect(catalog.products.find((p) => p.id === baryton.id)).toMatchObject({ deliveryAbroad: FEE, customs: true });
});

describe("customs", () => {
  it("are duty on the machine and its delivery, then VAT on all of it", () => {
    const customs = Math.ceil((1920 + FEE) * 1.027 * 1.2 - (1920 + FEE));
    const draft = order("FR", [[baryton.id, 1]]);
    expect(draft.shipping).toEqual({ method: "home", cost: FEE + customs, customs });
    expect(draft.total).toBe(1920 + FEE + customs);
  });

  it("are for the Baryton only, never in Israel, and refused without a rate", () => {
    expect(order("FR", [[soprano.id, 2]]).shipping).toEqual({ method: "home", cost: 75 });
    expect(order("IL", [[baryton.id, 1]]).shipping).toEqual({ method: "home", cost: 35 });
    expect(() => order("JP", [[baryton.id, 1]])).toThrow("invalid_shipping");
    expect(order("JP", [[soprano.id, 1]]).shipping).toEqual({ method: "home", cost: 75 });
    // The Soprano in the same parcel adds nothing.
    expect(order("US", [[baryton.id, 1], [soprano.id, 1]]).shipping).toMatchObject({ customs: 225 });
  });

  it("follow the price really paid, and are not waived with the delivery", () => {
    expect(order("US", [[baryton.id, 1]], coupon({ value: 50 })).shipping).toMatchObject({ customs: Math.ceil((960 + FEE) * 0.1) });
    expect(order("US", [[baryton.id, 1]], coupon({ type: "free_shipping", value: 0 }))).toMatchObject({
      shipping: { cost: 192, customs: 192 }, total: 1920 + 192,
    });
  });

  it("are whole in dollars too, and add up", () => {
    const { foreign, shipping } = order("US", [[baryton.id, 1]], undefined, "USD");
    expect(foreign).not.toBeNull();
    const customs = toForeign((shipping as { customs: number }).customs, { tenThousandths: 33_270 });
    expect(foreign).toMatchObject({ customs, shippingCost: 99 + customs, total: foreign!.subtotal + 99 + customs });
  });

  it("are named on the invoice and in the e-mail", () => {
    const draft = order("US", [[baryton.id, 1]]);
    const kept: Order = { ...draft, id: "SBTEST00000001" };
    expect(hypInvoiceLines({ ...kept, locale: "fr" })).toContain(`[0~Livraison et frais de douane~1~${FEE + 225}]`);
    const { html } = renderOrderEmail({ ...kept, locale: "en", orderId: kept.id } as never);
    expect(html).toContain("Customs fees");
    expect(html).toContain(">₪225<");
    expect(html).toContain(`>₪${FEE}<`);
  });
});

it("starts with valid rates, one per country", () => {
  const { customs } = baseShop().settings;
  expect(customs.filter((rate) => !isCustomsRate(rate))).toEqual([]);
  expect([customs.length, new Set(customs.map((r) => r.country)).size]).toEqual([32, 32]);
});

it("accepts percentages with two decimals, and no Israel", () => {
  const ok = (country: string, duty: number, vat: number) => isCustomsRate({ country, duty, vat });
  expect([ok("FR", 2.7, 20), ok("CH", 0, 8.1), ok("GB", 0.07, 100)]).toEqual([true, true, true]);
  expect([ok("IL", 1, 1), ok("fr", 1, 1), ok("FR", -1, 1), ok("FR", 1, 101), ok("FR", 1.234, 1), ok("FR", NaN, 1)]).toEqual(Array(6).fill(false));
  expect(customsFee("FR", [], { shippingCost: 0 }, catalog)).toBe(0);
});
