/**
 * Payment provider magic constants — Hyp (CreditGuard) + Yeshinvoice.
 * These IDs are not documented publicly; they were discovered from the
 * official WordPress plugin and Hyp dashboard probes. Keeping them in one
 * file means template/document switches happen here, not deep in lib code.
 */

import type { ForeignCurrency } from "@/config/currencies";
import type { Locale } from "@/config/locales";

/**
 * false = the shop takes orders on WhatsApp: no personal details asked, no payment
 * link given, no order recorded, no payment methods shown. true reopens everything.
 * Reopened on 2026-12-22 by the owner's decision, although Hyp does not yet bring
 * buyers back: see HYP_RETURNS_BUYERS.
 */
export const ONLINE_PAYMENT_OPEN: boolean = true;

/**
 * false = Hyp keeps buyers on its own page after they pay, so the site does not
 * confirm the order: the owner finds the payment in Hyp and records it by hand.
 * Buyers are told so above the payment page. true, once a real payment came back,
 * removes that sentence.
 */
export const HYP_RETURNS_BUYERS: boolean = false;

/**
 * true = a buyer abroad who chose this money pays in it with PayPal. Prices are shown in it either way.
 * Each waits for PayPal itself, and for a first invoice in that money checked in
 * Yeshinvoice's sandbox.
 */
export const FOREIGN_OPEN: Record<ForeignCurrency, boolean> = { USD: false, EUR: false };

/**
 * false = nothing is sent to Yeshinvoice for an order that a coupon made free. To be confirmed
 * by the accountant. Before true: Yeshinvoice has never been asked for a document of 0.
 */
export const FREE_ORDERS_GET_INVOICE: boolean = false;

/** Hyp `tmp` template ID. Currently uses the short form (no address fields,
 *  installments + explicit ApplePay). Switch in one place if Hyp adds new
 *  templates on the masof. */
export const HYP_TEMPLATE_ID = "7";

export const HYP_BASE_URL =
  process.env.HYP_API_URL || "https://icom.yaad.net/p/";

export const HYP_CURRENCY_CODE = "1"; // 1 = ILS in Hyp's PayProtocol

/** Most monthly payments a buyer can choose on Hyp's page, without interest. */
export const MAX_INSTALMENTS = 3;

/** Yeshinvoice document type IDs (from WC plugin source). */
export const YESHINVOICE_DOCUMENT_TYPE = {
  receipt: 6,
  taxInvoiceReceipt: 9, // חשבונית מס/קבלה — pick this once payment is received
  donation: 11,
} as const;

/** Yeshinvoice currency IDs. */
export const YESHINVOICE_CURRENCY_ID = {
  ILS: 1,
  USD: 2,
  EUR: 3,
  GBP: 4,
} as const;

export const YESHINVOICE_BASE_URL =
  process.env.YESHINVOICE_API_URL ||
  "https://api.yeshinvoice.co.il/api/v1/wcOrder";

/**
 * The documented API, used for invoices in dollars or euros: `wcOrder` takes no rate of ours.
 * Its numbers are not those of `wcOrder`.
 * https://user.yeshinvoice.co.il/api/doc
 */
export const YESHINVOICE_DOCUMENT_URL =
  process.env.YESHINVOICE_DOCUMENT_API_URL ||
  "https://api.yeshinvoice.co.il/api/v1.1/createDocument";

export const YESHINVOICE_DOCUMENT = {
  currencyId: { USD: 29, EUR: 9 } satisfies Record<ForeignCurrency, number>,
  /** Only Hebrew and English are documented. */
  langId: { fr: 139, en: 139, he: 359 },
  taxInvoiceReceipt: 9,
  closed: 2,
  /** The default is 4, "without VAT". */
  vatIncluded: 2,
  paidWithPayPal: 5,
} as const;

/** Default invoice configuration when emitting a tax-invoice/receipt. */
export const INVOICE_DEFAULTS = {
  documentType: YESHINVOICE_DOCUMENT_TYPE.taxInvoiceReceipt,
  currencyId: YESHINVOICE_CURRENCY_ID.ILS,
  includeVat: "1" as const,
  sendEmail: "1" as const,
  sendSms: "0" as const,
};

/** Currency symbol shown in UI + emails. */
export const CURRENCY_SYMBOL = "₪";

export type { Locale };
