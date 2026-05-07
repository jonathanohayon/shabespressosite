/**
 * Shipping configuration: pickup points and home-delivery prices.
 * Add a city here and it shows up in the cart automatically.
 */

export const PICKUP_CITIES = ["Jerusalem", "Ashdod", "Netanya"] as const;
export type PickupCity = (typeof PICKUP_CITIES)[number];

export const PICKUP_COST = 0;
export const HOME_DELIVERY_COST_IL = 35;
export const HOME_DELIVERY_COST_INTL = 75;

export function homeDeliveryCost(isIsrael: boolean): number {
  return isIsrael ? HOME_DELIVERY_COST_IL : HOME_DELIVERY_COST_INTL;
}
