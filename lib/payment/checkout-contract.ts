/**
 * Wire format of `POST /api/hyp/create-payment`. Browser-safe: types only.
 */

import type { Currency, ForeignCurrency } from "@/config/currencies";
import type { ConsentVersion } from "@/config/marketing-consent";
import type { DeliveryStatus } from "@/lib/admin/types";
import type { WholeShekels } from "@/lib/catalog/types";
import type { CouponRefusal } from "@/lib/coupons/types";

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
  /** The code of a coupon, as typed. Absent = none. `expectedTotal` is then the discounted total. */
  coupon?: string;
  /** Random id kept until the order is paid, so that several links count as one attempt. */
  attemptId?: string;
  /**
   * The marketing box, never ticked in advance. `version` is `CONSENT_VERSION`,
   * the wording shown. Absent = no: the checkout has not shown it since 2026-12-29.
   */
  marketingConsent?: { accepted: boolean; version: ConsentVersion };
};

export type CreatePaymentReply = {
  url: string;
  orderId: string;
  amount: WholeShekels;
  /** Before the discount. */
  subtotal: WholeShekels;
  discount: WholeShekels;
  /** Customs included. */
  shippingCost: WholeShekels;
  currency: "ILS";
};

/** `POST /api/paypal/create-order`, with the body of a card payment. */
export type CreatePayPalReply = {
  paypalOrderId: string;
  orderId: string;
  /** What PayPal will charge: subtotal - discount + shippingCost. All are in `currency`. */
  amount: number;
  subtotal: number;
  discount: number;
  /** Customs included. */
  shippingCost: number;
  currency: Currency;
};

/** `POST /api/checkout/free`, with the body of a card payment, and `POST /api/checkout/free/confirmation {confirmation}`. */
export type FreeOrderReply = {
  ok: true;
  orderId: string;
  /** Unguessable, for the address of the success page. */
  confirmation: string;
  pickupCity: string | null;
  pickupCityId: string | null;
  /** "skipped": no invoice is made for an order of 0. */
  invoice: DeliveryStatus;
  email: DeliveryStatus;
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
  /** 409: take the coupon off, or show why it does not apply. Nothing was recorded. `minimum`: whole shekels. `quantity`: machines. */
  | ({ error: "coupon_refused" } & CouponRefusal)
  /** 429: too many wrong codes. Without a coupon the order goes through. */
  | { error: "too_many_tries"; retryAfterSeconds: number }
  /** 409, card and PayPal: the coupon leaves nothing to pay. Use `POST /api/checkout/free`. */
  | { error: "nothing_to_pay" }
  /** 409: these machines are off sale. */
  | { error: "unavailable"; productIds: string[] }
  /** 502 */
  | { error: "payment_unavailable" }
  /** 503: `ONLINE_PAYMENT_OPEN` in `config/payment.ts` is false. Nothing was recorded. */
  | { error: "checkout_closed" };
