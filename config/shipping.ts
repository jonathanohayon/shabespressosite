/**
 * Shipping configuration: pickup points and home-delivery prices.
 * Add a city here and it shows up in the cart automatically.
 */

export const PICKUP_CITIES = ["Jerusalem", "Ashdod", "Netanya"] as const;
export type PickupCity = (typeof PICKUP_CITIES)[number];

export const PICKUP_COST = 0;
export const HOME_DELIVERY_COST_IL = 35;
export const HOME_DELIVERY_COST_INTL = 75;
/** An order of accessories alone: always delivered, never a pickup, at one price for the whole world. */
export const ACCESSORY_DELIVERY_COST = 35;
