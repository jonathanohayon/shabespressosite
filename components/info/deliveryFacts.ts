import { HOME_DELIVERY_COST_IL, HOME_DELIVERY_COST_INTL, PICKUP_CITIES } from "@/config/shipping";
import { pickupCityLabel } from "@/lib/cities";

/** Values for the info messages, always read from the shipping config. */
export function deliveryFacts(locale: string) {
  return {
    cities: new Intl.ListFormat(locale, { type: "conjunction" }).format(PICKUP_CITIES.map((c) => pickupCityLabel(c, locale))),
    priceIsrael: `₪${HOME_DELIVERY_COST_IL}`,
    priceAbroad: `₪${HOME_DELIVERY_COST_INTL}`,
  };
}
