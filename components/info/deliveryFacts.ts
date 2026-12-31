import { pickLocale } from "@/config/locales";
import { ACCESSORY_DELIVERY_COST } from "@/config/shipping";
import { getPublicCatalog } from "@/lib/catalog";
import { accessoriesOnly } from "@/lib/catalog/pricing";

/** Values for the info messages, always read from the shop's settings. */
export async function deliveryFacts(locale: string) {
  const { delivery, pickupPoints, products } = await getPublicCatalog();
  const names = pickupPoints.map(({ name }) => name[pickLocale(locale)]);
  return {
    hasPickup: names.length > 0,
    cities: new Intl.ListFormat(locale, { type: "conjunction" }).format(names),
    priceIsrael: `₪${delivery.israel}`,
    priceAbroad: `₪${delivery.international}`,
    priceAccessories: `₪${ACCESSORY_DELIVERY_COST}`,
    /** Machines whose customs are paid at the order. "" = none. */
    withCustoms: new Intl.ListFormat(locale, { type: "conjunction" }).format(
      products.filter(({ customs }) => customs).map(({ name }) => name),
    ),
    /** Machines with their own fee abroad, counted for each one. */
    ownFees: products.flatMap(({ name, id, deliveryAbroad }) =>
      accessoriesOnly([{ id }]) || deliveryAbroad === null ? [] : [{ name, price: `₪${deliveryAbroad}` }],
    ),
  };
}
