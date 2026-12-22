/**
 * Payment methods shown to buyers before the Hyp page. Show only what this
 * terminal really offers: the list must match Hyp's own page.
 */

export type PaymentMethodId = "visa" | "mastercard" | "amex" | "diners" | "applepay" | "googlepay";

/** TODO before merge: replace with the list confirmed on this terminal. */
export const PAYMENT_METHODS: PaymentMethodId[] = ["visa", "mastercard"];

/** Height of Hyp's page for the template in use, so the frame has no scrollbar of its own. */
export const PAYMENT_FRAME_HEIGHT = 720;

/** Without a loaded page after this long, the buyer is offered a retry. */
export const PAYMENT_FRAME_TIMEOUT_MS = 20_000;

/** Instalments line under the price, from this price up. null = not offered. */
export const INSTALMENTS: { minPrice: number; count: number } | null = null;
