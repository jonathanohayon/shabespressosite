/**
 * Wire format of `POST /api/hyp/create-payment`. Browser-safe: types only.
 *
 * Fields marked "next" are agreed but not read by the server yet; sending them
 * today is harmless.
 */

import type { WholeShekels } from "@/lib/catalog/types";

export type CreatePaymentRequest = {
  locale: string;
  items: { id: string; quantity: number }[];
  shipping: { method: "pickup"; city: string } | { method: "home"; country: string };
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    zip?: string;
  };
  /**
   * Next. The total the buyer was looking at, delivery included. Only compared,
   * never charged: the server's own amount is the only one sent to Hyp.
   */
  expectedTotal?: WholeShekels;
  /** Next. Random id kept for the whole visit to the checkout; counts attempts. */
  attemptId?: string;
};

export type CreatePaymentReply = {
  url: string;
  orderId: string;
  amount: WholeShekels;
  subtotal: WholeShekels;
  shippingCost: WholeShekels;
  currency: "ILS";
  orderToken: string;
};

export type CreatePaymentError =
  /** 400 */
  | { error: "invalid_request" | "invalid_items" | "invalid_shipping" | "invalid_customer" }
  /** Next, 409: reload `GET /api/catalog` and show the new total before paying. */
  | { error: "price_changed"; amount: WholeShekels }
  /** Next, 409: these machines are off sale. */
  | { error: "unavailable"; productIds: string[] }
  /** 502 */
  | { error: "payment_unavailable" };
