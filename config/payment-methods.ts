/**
 * Payment methods shown to buyers before the Hyp page: only what this terminal
 * was seen to offer on Hyp's own page (22 December 2026: card and Google Pay).
 * Apple Pay is on in the account, and shown only to devices that can use it.
 * Card brands are not confirmed, so they are not named.
 * PayPal is not on Hyp's page: PaymentMethods adds it once the server has its keys.
 * "bit" is ready: add the word below once the method
 * shows on Hyp's page for this terminal, never before.
 */

export type PaymentMethodId = "card" | "googlepay" | "applepay" | "bit";

export const PAYMENT_METHODS: PaymentMethodId[] = ["card", "googlepay", "applepay"];

/** Height of Hyp's page for the template in use, so the frame has no scrollbar of its own. */
export const PAYMENT_FRAME_HEIGHT = 720;

/** Without a loaded page after this long, the buyer is offered a retry. */
export const PAYMENT_FRAME_TIMEOUT_MS = 20_000;

/** Instalments line under the price, from this price up. null = not offered. */
export const INSTALMENTS: { minPrice: number; count: number } | null = null;
