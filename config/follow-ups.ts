/** The e-mails a buyer gets after a purchase. Browser-safe. */

/** Days between the payment and each e-mail: nothing tells us when a machine arrives. */
export const FOLLOW_UP_DAYS = { tips: 7, review: 21 } as const;

export type FollowUp = keyof typeof FOLLOW_UP_DAYS;

/** An e-mail this many days late is not sent any more. */
export const FOLLOW_UP_LATE_DAYS = 7;
