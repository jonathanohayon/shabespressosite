/**
 * Contract between the admin screens and the server. Browser-safe: types only.
 *
 * Pages under /admin are server components: they call `requireAdmin()` first,
 * then read through `getAdminService()`. Forms call the routes below with JSON.
 * Every route answers 401 {error:"unauthorized"} without a valid session,
 * 403 {error:"forbidden"} on a foreign Origin, 503 {error:"unavailable"} when
 * the database is down.
 *
 *   POST /api/admin/login                 LoginRequest → 204 | LoginError
 *   POST /api/admin/logout                → 204
 *   PUT  /api/admin/products/{id}         ProductOverride → SaveResult<AdminProduct>
 *   PUT  /api/admin/settings              ShopSettings → SaveResult<ShopSettings>
 *   POST /api/admin/coupons               CouponInput → SaveResult<Coupon>
 *   PUT  /api/admin/coupons/{id}          CouponInput → SaveResult<Coupon> (404)
 *   POST /api/admin/coupons/{id}/active   {active: boolean} → {ok: true, value: Coupon} (404)
 *   DELETE /api/admin/coupons/{id}        → 204 (404)
 *   POST /api/admin/orders/{id}/retry     RetryRequest → RetryResult (404, 409 when refused)
 *   GET  /api/admin/orders/{id}/invoice   → 302 to the document (404)
 *   POST /api/admin/orders/{id}/cancel    {cancelled: boolean} → CancelResult (404, 409 when refused)
 *   POST /api/admin/orders/{id}/handover  HandoverRequest → HandoverResult (400, 404, 409 when refused)
 *   POST /api/admin/orders/{id}/payment   RecordPaymentRequest → RecordPaymentResult (400, 404, 409)
 *   POST /api/admin/orders/{id}/refund    {amount: `foreign.total`, or `total`} → RefundResult (404, 409 when refused)
 *   PUT  /api/admin/marketing             MarketingFile → {ok: true}
 *   GET  /api/admin/marketing/pictures/{id}  → the picture (404)
 *   POST /api/admin/orders/{id}/refund/outcome  {saw: RefundSeen} → ResolveRefundResult (404, 409)
 *
 * Amounts are whole shekels. Instants are ISO 8601 in UTC (`IsoUtc`); calendar
 * days are YYYY-MM-DD in Asia/Jerusalem (`ShopDate`).
 */

import type { Currency } from "@/config/currencies";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { OverrideError } from "@/lib/catalog/pricing";
import type { ShopDate } from "@/lib/catalog/dates";
import type {
  CustomsRate, DeliveryFees,
  PickupPoint,
  ProductOverride,
  SellableProduct,
  WholeShekels,
} from "@/lib/catalog/types";
import type { Coupon, CouponInput, CouponSaveError, OrderCoupon } from "@/lib/coupons/types";
import type { Locale } from "@/config/locales";
import type { MarketingData, MarketingFile, Picture } from "@/lib/marketing/types";
import type { SendOutcome } from "@/lib/orders/types";
import type { Customer } from "@/lib/hyp";
import type { Localized } from "@/lib/products";

/** Example: "2026-12-22T12:00:00.000Z". */
export type IsoUtc = string;

/* ---------- sign-in ---------- */

export type LoginRequest = { email: string; password: string };

/** 401, 429, 503. The same 401 for a wrong e-mail and a wrong password. */
export type LoginError =
  | { error: "invalid_credentials" }
  | { error: "too_many_attempts"; retryAfterSeconds: number }
  | { error: "login_closed" };

export type AdminSession = { expiresAt: IsoUtc };

/* ---------- saving ---------- */

export type SaveResult<T, E extends string = string> =
  | { ok: true; value: T }
  | { ok: false; errors: E[] };

/* ---------- products ---------- */

export type AdminProduct = {
  id: string;
  name: string;
  /** From `lib/products.ts`, what `override.price: null` falls back to. */
  basePrice: WholeShekels;
  override: ProductOverride;
  /** What buyers see right now. */
  current: Pick<SellableProduct, "price" | "regularPrice" | "originalPrice" | "sale" | "available">;
};

export type ProductSaveError = OverrideError | "unknown_product";

/* ---------- settings ---------- */

export type ShopSettings = {
  delivery: DeliveryFees;
  /** By country code. For the machines with `customs` on. */
  customs: CustomsRate[];
  pickupPoints: PickupPoint[];
  /** Where the shop's copy of each order goes; null = no copy is sent. */
  orderCopyEmail: string | null;
  banner: { enabled: boolean; text: Localized<string> };
  /**
   * E-mails sent some days after a purchase (`config/follow-ups.ts`). Turning
   * one on concerns only orders paid from then on. Replies go to
   * `orderCopyEmail`; without it none is sent.
   */
  tipsEmail: boolean;
  reviewEmail: boolean;
};

export type SettingsSaveError =
  | "invalid_delivery_fee"
  /** A percentage, or a country named twice. */
  | "invalid_customs"
  | "invalid_pickup_point"
  | "invalid_order_copy_email"
  /** An enabled banner needs its text in all three languages. */
  | "invalid_banner";

/* ---------- orders ---------- */

/**
 * `created` means "a payment link was made and nothing more is known". The buyer
 * may have left, or paid and closed the tab before returning. Show it as "not
 * confirmed" ("non confirmé"), never as abandoned or unpaid.
 */
export type OrderStatus = "created" | "paid" | "failed";

/**
 * `failed`: refused for certain, safe to retry.
 * `unknown`: no answer came back, it may have been sent.
 * `skipped`: the owner recorded the payment and chose to send nothing, for good.
 */
export type DeliveryStatus = "not_due" | "pending" | "skipped" | SendOutcome;

/** `unknown`: Hyp gave no clear answer. The money may have been returned: look in Hyp. */
export type RefundStatus = "none" | "pending" | "refunded" | "unknown";

/** `cancelled`: undone before Hyp charged the card. `refunded`: returned by a second transaction. */
export type RefundHow = "cancelled" | "refunded";

export type OrderSummary = {
  id: string;
  status: OrderStatus;
  createdAt: IsoUtc;
  paidAt: IsoUtc | null;
  /**
   * When the shop marked this paid order as cancelled; null = not cancelled.
   * Only a mark: it returns no money. The order leaves revenue, the follow-up
   * e-mails and `needsAttention`.
   */
  cancelledAt: IsoUtc | null;
  /** A refunded order leaves revenue, the follow-up e-mails and retries too. */
  refund: RefundStatus;
  /** null unless `refund` is "refunded". */
  refundedAt: IsoUtc | null;
  refundHow: RefundHow | null;
  /** null once the details of an unpaid order are deleted, after 30 days. */
  customerName: string | null;
  /** Delivery included. The order's value in shekels, whatever its currency: the only amount to add up. */
  total: WholeShekels;
  /**
   * What the buyer paid, or was asked for, in dollars or euros: show these amounts and not the
   * shekels, and send `foreign.total` to refund. null = shekels, as for every card.
   */
  foreign: ForeignAmounts | null;
  method: "pickup" | "home";
  country: string;
  locale: Locale;
  invoice: DeliveryStatus;
  email: DeliveryStatus;
  /** When the order was given to the carrier, or was ready at its pickup point; null = still to prepare. */
  handedAt: IsoUtc | null;
  /** The e-mail that told the buyer so. "skipped": the owner chose to send none. */
  notice: DeliveryStatus;
};

export type PaidWith = "hyp" | "paypal";

/** "wrong_number": that payment never existed, its number was typed by mistake. */
export type SecondPaymentOutcome = "given_back" | "wrong_number";

/** `transactionId`: the payment that goes away, either of the two. Moves no money and calls nobody. */
export type SettleSecondPaymentRequest = { transactionId: string; outcome: SecondPaymentOutcome };

export type SettleSecondPaymentResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_paid_twice"
        | "already_settled"
        /** Neither of the two payments has this number. */
        | "unknown_transaction"
        /** Hyp or PayPal confirmed that payment: its number cannot be wrong. */
        | "payment_is_real";
    };

export type OrderDetail = OrderSummary & {
  items: { productId: string; name: string; unitPrice: WholeShekels; quantity: number }[];
  /** Before the coupon. total = subtotal - coupon.discount + shippingCost. */
  subtotal: WholeShekels;
  /** Customs included. */
  shippingCost: WholeShekels;
  /** The part of `shippingCost` for customs, 0 = none. For an order in dollars or euros, show `foreign.customs`. */
  customs: WholeShekels;
  /**
   * As it was when the order was placed, in shekels. For an order in dollars or euros, show
   * `foreign.discount`. `shippingWaived`: the delivery that free shipping took off.
   */
  coupon: Pick<OrderCoupon, "code" | "type" | "value" | "freeQuantity" | "discount" | "shippingWaived"> | null;
  /** The carrier's number, or the address of its tracking page. */
  tracking: string | null;
  /** Pickup point id, for a pickup order. */
  pickupCity: string | null;
  /** null like `customerName`. */
  customer: Customer | null;
  /** null while the order is not paid. "free": a coupon left nothing to pay, so there is no payment and nothing to refund. */
  paidWith: PaidWith | "free" | null;
  /** Hyp's or PayPal's number of the payment; null while the order is not paid. */
  transactionId: string | null;
  /**
   * The order was paid twice. While `outcome` is null, the owner has to give one of
   * the two back, or say that its number was wrong. Then this is the payment that
   * went away, and `paidWith` and `transactionId` are the one that stays.
   */
  secondPayment: {
    with: PaidWith;
    transactionId: string;
    outcome: SecondPaymentOutcome | null;
    /** What this one took. The other took `foreign.total`, or `total` in shekels. */
    charged: { currency: Currency; total: number };
  } | null;
  /** The Hyp number the owner typed, if any: the only one that can be a "wrong_number". */
  typedTransactionId: string | null;
  /** Hyp's number of the refund, when it made a second transaction. */
  refundTransactionId: string | null;
  /**
   * Who issues the tax invoice of this order. `canOpen`: `GET /api/admin/orders/{id}/invoice`
   * leads to it. Null while the order is not paid, and for a free one.
   */
  invoiceDocument: { by: "hyp" | "yeshinvoice"; number: string | null; canOpen: boolean } | null;
};

export type OrderQuery = {
  status?: OrderStatus;
  /**
   * Orders whose refund is unknown, orders paid twice and not settled, and paid ones, neither cancelled nor
   * refunded, whose invoice or e-mail is failed or unknown.
   */
  needsAttention?: boolean;
  refunded?: boolean;
  /** Paid, not handed over yet, neither cancelled nor being refunded. */
  toPrepare?: boolean;
  /** `nextCursor` of the previous page. */
  cursor?: string;
};

/** Newest first. */
export type OrderPage = { orders: OrderSummary[]; nextCursor: string | null };

export type RetryRequest = {
  what: "invoice" | "email" | "notice";
  /**
   * Required when the status is `unknown`: the admin has looked and found that
   * nothing was sent. Without it a second tax invoice could be issued. For an
   * invoice, the question must name Yeshinvoice and the order number.
   */
  confirmedNotSent?: boolean;
};

export type RetryResult =
  | { ok: true; status: DeliveryStatus }
  | { ok: false; error: "not_found" | "not_paid" | "not_retryable" | "confirmation_required" };

/** Doing it twice is harmless; false undoes it. */
export type CancelResult =
  | { ok: true; cancelledAt: IsoUtc | null }
  | { ok: false; error: "not_found" | "not_paid" };

/** `done: false` undoes it, and unsends nothing. `tracking` counts for a home delivery only. */
export type HandoverRequest = { done: true; tracking: string | null; notify: boolean } | { done: false };

export type HandoverResult =
  | { ok: true; notice: DeliveryStatus }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_paid"
        /** Cancelled, or with a refund, even an unknown one. */
        | "closed"
        | "already_done"
        /** Its e-mail is leaving at this moment. */
        | "in_progress";
    };

/**
 * For a buyer who paid but never came back to this site. Nothing here can ask
 * Hyp: the owner vouches that this payment succeeded there, for this order's
 * number and total. It cannot be undone.
 */
export type RecordPaymentRequest = {
  /** Hyp's number of the payment: 4 to 15 digits. */
  transactionId: string;
  /** false: no invoice and no e-mail, now or later. For a payment about to be refunded. */
  sendDocuments: boolean;
};

export type RecordPaymentResult =
  /** `paidTwice`: PayPal had paid it already. Nothing was sent; both payments are kept. */
  | { ok: true; invoice: DeliveryStatus; email: DeliveryStatus; paidTwice?: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "already_paid"
        | "invalid_transaction"
        /** This transaction already paid another order. */
        | "transaction_used"
        /** Also: documents asked for an order whose buyer's details were deleted. */
        | "invalid_request";
    };

export type RefundRefusal = "amount_too_high" | "not_allowed" | "other";

/**
 * Always the whole total, as stored; the amount sent is only compared with it.
 * "refused" is certain: no money moved, and the refund can be tried again.
 * "unknown" stays on the order until the owner says what Hyp shows.
 */
export type RefundResult =
  | { ok: true; refundedAt: IsoUtc; how: RefundHow }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_paid"
        | "already_refunded"
        | "in_progress"
        | "amount_mismatch"
        | "no_transaction"
        /** Not settled yet. Which of the two payments to give back is the owner's choice. */
        | "paid_twice"
        | "unknown";
    }
  /** `code`: Hyp's own number, or PayPal's own word, to quote to its support. */
  | { ok: false; error: "refused"; reason: RefundRefusal; code: string };

/**
 * What the owner saw in Hyp after an unknown refund. It is only written down: Hyp
 * is not asked. "nothing" (the money did not move) needs a confirmation on screen:
 * a payment can be marked as cancelled in Hyp without any refund next to it. The
 * order can then be refunded again, but only by cancelling the payment: if Hyp
 * says that it is too late, it is unknown again and the owner refunds in Hyp.
 */
export type RefundSeen = RefundHow | "nothing";

export type ResolveRefundResult =
  | { ok: true; refund: "refunded" | "none"; refundedAt: IsoUtc | null }
  | { ok: false; error: "not_found" | "not_unknown" };

/* ---------- dashboard ---------- */

export type StatsRange =
  | { preset: "today" | "7d" | "30d" | "90d" }
  | { preset: "custom"; from: ShopDate; to: ShopDate };

export type Breakdown = { key: string; revenue: WholeShekels; orders: number };

/**
 * Revenue, label "confirmé sur ce site": orders whose payment Hyp confirmed to
 * this site or the owner recorded, on that day. It leaves out sales made on the
 * Wix shop, buyers who paid but closed the tab before coming back, and cancelled
 * or refunded orders.
 */
export type Stats = {
  from: ShopDate;
  to: ShopDate;
  /** Delivery included. */
  revenue: WholeShekels;
  deliveryRevenue: WholeShekels;
  paidOrders: number;
  /** revenue / paidOrders, rounded; null when there is no paid order. */
  averageBasket: WholeShekels | null;
  /** Every day of the range, zeros included. */
  perDay: { date: ShopDate; revenue: WholeShekels; orders: number }[];
  /** Delivery excluded. */
  byProduct: { productId: string; name: string; revenue: WholeShekels; quantity: number }[];
  /** Keys: "pickup", "home". */
  byMethod: Breakdown[];
  byLocale: Breakdown[];
  /** Keys: ISO country codes. */
  byCountry: Breakdown[];
  /**
   * Checkouts started in the range, one per buyer attempt however many payment
   * links it made. attempts = paid + failed + notConfirmed.
   *
   * - paid: ended in a confirmed payment, even on a later day than the range,
   *   and even if the order was cancelled afterwards.
   * - failed: Hyp sent the buyer back with a refusal. Rare: Hyp shows most card
   *   refusals on its own page and does not tell us.
   * - notConfirmed, label "non confirmé": all the others.
   * - conversion: paid / attempts, from 0 to 1; null without attempts.
   */
  funnel: {
    attempts: number;
    paid: number;
    failed: number;
    notConfirmed: number;
    conversion: number | null;
  };
};

/** `previous` has the same number of days and ends the day before `current` starts. */
export type StatsReport = { current: Stats; previous: Stats };

/* ---------- history ---------- */

export type AuditEntry = {
  at: IsoUtc;
  /** "product:<id>", "order:<id>", "coupon:<id>" or "settings". */
  subject: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
};

/* ---------- service ---------- */

export interface AdminService {
  listProducts(): Promise<AdminProduct[]>;
  saveProduct(
    id: string,
    override: ProductOverride,
  ): Promise<SaveResult<AdminProduct, ProductSaveError>>;
  getSettings(): Promise<ShopSettings>;
  saveSettings(settings: ShopSettings): Promise<SaveResult<ShopSettings, SettingsSaveError>>;
  /** Newest first, without the deleted ones. */
  listCoupons(): Promise<Coupon[]>;
  /** `id` null = a new one, active at once. */
  saveCoupon(id: string | null, coupon: CouponInput): Promise<SaveResult<Coupon, CouponSaveError>>;
  /** null = no such coupon. */
  setCouponActive(id: string, active: boolean): Promise<Coupon | null>;
  /** Frees its code; orders keep what they had. False = no such coupon. */
  deleteCoupon(id: string): Promise<boolean>;
  listOrders(query?: OrderQuery): Promise<OrderPage>;
  getOrder(id: string): Promise<OrderDetail | null>;
  /** Where the owner's browser downloads the tax invoice; null = no address known. */
  invoiceLink(orderId: string): Promise<string | null>;
  /** A cancelled order is `not_retryable`, and so is one with a refund, even an unknown one. */
  retry(orderId: string, request: RetryRequest): Promise<RetryResult>;
  setCancelled(orderId: string, cancelled: boolean): Promise<CancelResult>;
  handOver(orderId: string, request: HandoverRequest): Promise<HandoverResult>;
  recordPayment(orderId: string, request: RecordPaymentRequest): Promise<RecordPaymentResult>;
  refund(orderId: string, amount: number): Promise<RefundResult>;
  resolveRefund(orderId: string, saw: RefundSeen): Promise<ResolveRefundResult>;
  settleSecondPayment(orderId: string, request: SettleSecondPaymentRequest): Promise<SettleSecondPaymentResult>;
  /** null when the range is not valid. */
  getStats(range: StatsRange): Promise<StatsReport | null>;
  /** Everything stored about the ads and the visits. */
  getMarketing(): Promise<MarketingData>;
  /** Replaces the days that the file covers. */
  importMarketing(file: MarketingFile): Promise<void>;
  /** A picture of an ad. */
  getPicture(id: string): Promise<Picture | null>;
  /** Newest first, at most 100; of one subject, or of all. */
  listAudit(subject?: string): Promise<AuditEntry[]>;
}
