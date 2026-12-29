/** What the shop sells and at what price. Browser-safe: types only. */

import type { ForeignCurrency } from "@/config/currencies";
import type { Localized, Product } from "@/lib/products";
import type { ShopDate } from "./dates";

/** An amount in whole shekels, VAT included: 295 is ₪295. Never agorot. */
export type WholeShekels = number;

/** Both days are included. null = no limit on that side. */
export type Sale = {
  price: WholeShekels;
  startsOn: ShopDate | null;
  endsOn: ShopDate | null;
};

/** What the admin can change on a product. */
export type ProductOverride = {
  /** null = the price in `lib/products.ts`. */
  price: WholeShekels | null;
  sale: Sale | null;
  available: boolean;
  /**
   * For one machine sent outside Israel. null = the general fee of the settings;
   * 0 = free. The rule is `homeDeliveryFee` in `pricing.ts`.
   */
  deliveryAbroad: WholeShekels | null;
  /** The same fee in whole dollars, at the rate of the day. Not null = it replaces `deliveryAbroad`. */
  deliveryAbroadUsd: number | null;
  /** The buyer pays the customs of their country at the order: `customs` in the settings. */
  customs: boolean;
};

/**
 * A product at today's price. It is a `Product`, so existing components take it:
 * `price` is what the buyer pays, `originalPrice` is the struck-through price,
 * higher than `price` only while a sale runs.
 */
export type SellableProduct = Product & {
  /** The price outside any sale. */
  regularPrice: WholeShekels;
  /** The sale running now; null when there is none, or when it is not that day yet. */
  sale: Sale | null;
  /** false = shown but not sellable; the server refuses it at checkout. */
  available: boolean;
  /** In shekels, whatever money it was set in. */
  deliveryAbroad: ProductOverride["deliveryAbroad"];
  customs: boolean;
};

export type PickupPoint = {
  /** What checkout sends as `shipping.city`. Never changes once created. */
  id: string;
  name: Localized<string>;
  active: boolean;
  /** In all three languages, or "" in all three = not filled in: hide the line. */
  address: Localized<string>;
  /** Free text, line breaks allowed. */
  hours: Localized<string>;
  instructions: Localized<string>;
  /** "" = not filled in. */
  phone: string;
  contact: string;
};

/** In percent, two decimals at most. `vat`: the country's own VAT, on the goods, the delivery and the duty. */
export type CustomsRate = { country: string; duty: number; vat: number };

export type DeliveryFees = { israel: WholeShekels; international: WholeShekels };

/** Reply of `GET /api/catalog` (public, no session), for the cart and other browser code. */
export type PublicCatalog = {
  currency: "ILS";
  products: Pick<
    SellableProduct,
    "id" | "slug" | "name" | "price" | "regularPrice" | "originalPrice" | "sale" | "available" | "deliveryAbroad" | "customs"
  >[];
  delivery: DeliveryFees;
  /** The countries whose customs are paid at the order. */
  customs: CustomsRate[];
  /** Active points only. */
  pickupPoints: Omit<PickupPoint, "active">[];
  /** null = banner off. */
  banner: Localized<string> | null;
  /** PayPal's public id of the shop. Missing or null = PayPal is not offered. */
  paypalClientId?: string | null;
  /**
   * To show prices only, whatever may be paid. Shekels for one dollar or euro, in ten-thousandths,
   * for `inForeign` in `lib/exchange-rate.ts`. Missing or null = show shekels.
   */
  displayRates?: Record<ForeignCurrency, { tenThousandths: number } | null>;
  /**
   * What PayPal may charge now, at the same rate as `displayRates`. Missing or null = shekels only.
   * `payableAbroad` in `config/currencies.ts` says for which deliveries.
   */
  rates?: Record<ForeignCurrency, { tenThousandths: number } | null>;
};
