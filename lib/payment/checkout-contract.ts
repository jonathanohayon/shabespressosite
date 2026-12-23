/**
 * Wire format of `POST /api/hyp/create-payment`. Browser-safe: types only.
 */

import type { Currency, ForeignCurrency } from "@/config/currencies";
import type { ConsentVersion } from "@/config/marketing-consent";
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
   * The total the buyer was looking at, delivery included. Only compared,
   * never charged: the server's own amount is the only one sent to Hyp.
   */
  expectedTotal?: number;
  /** The currency of `expectedTotal`. Not "ILS": PayPal only, a delivery abroad, and a money with a rate in `rates`. Absent = "ILS". */
  currency?: Currency;
  /** Random id kept until the order is paid, so that several links count as one attempt. */
  attemptId?: string;
  /**
   * The marketing box, never ticked in advance. `version` is `CONSENT_VERSION`,
   * the wording shown. Absent = no.
   */
  marketingConsent?: { accepted: boolean; version: ConsentVersion };
};

export type CreatePaymentReply = {
  url: string;
  orderId: string;
  amount: WholeShekels;
  subtotal: WholeShekels;
  shippingCost: WholeShekels;
  currency: "ILS";
};

/** `POST /api/paypal/create-order`, with the body of a card payment. */
export type CreatePayPalReply = {
  paypalOrderId: string;
  orderId: string;
  /** What PayPal will charge. All three are in `currency`. */
  amount: number;
  subtotal: number;
  shippingCost: number;
  currency: Currency;
};

export type CreatePaymentError =
  /** 400 */
  | { error: "invalid_request" | "invalid_items" | "invalid_shipping" | "invalid_customer" }
  /** 409: reload `GET /api/catalog` and show the new total before paying. */
  | {
      error: "price_changed";
      amount: number;
      /** Absent = shekels, even for a buyer who asked for dollars or euros: there are none now. */
      currency?: ForeignCurrency;
    }
  /** 409: an order of this attempt is paid. Forget the attempt; the next purchase is another one. */
  | { error: "already_paid"; orderId: string }
  /** 409: these machines are off sale. */
  | { error: "unavailable"; productIds: string[] }
  /** 502 */
  | { error: "payment_unavailable" }
  /** 503: `ONLINE_PAYMENT_OPEN` in `config/payment.ts` is false. Nothing was recorded. */
  | { error: "checkout_closed" };
