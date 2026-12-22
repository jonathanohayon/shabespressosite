import type { PickupCity } from "@/config/shipping";

const LABELS: Record<PickupCity, Record<string, string>> = {
  Jerusalem: { fr: "Jérusalem", en: "Jerusalem", he: "ירושלים" },
  Ashdod: { fr: "Ashdod", en: "Ashdod", he: "אשדוד" },
  Netanya: { fr: "Netanya", en: "Netanya", he: "נתניה" },
};

/** Display name of a pickup city. The city id itself is what the server expects. */
export function pickupCityLabel(city: PickupCity, locale: string): string {
  return LABELS[city][locale] ?? city;
}
