/**
 * Payment methods shown to buyers before the Hyp page: only what this terminal
 * was seen to offer on Hyp's own page (22 December 2026: card and Google Pay).
 * Card brands and Apple Pay are not confirmed, so they are not named.
 */

export type PaymentMethodId = "card" | "googlepay";

export const PAYMENT_METHODS: PaymentMethodId[] = ["card", "googlepay"];

/** Height of Hyp's page for the template in use, so the frame has no scrollbar of its own. */
export const PAYMENT_FRAME_HEIGHT = 720;

/** Without a loaded page after this long, the buyer is offered a retry. */
export const PAYMENT_FRAME_TIMEOUT_MS = 20_000;

/** Instalments line under the price, from this price up. null = not offered. */
export const INSTALMENTS: { minPrice: number; count: number } | null = null;
