import { getLocale, getTranslations } from "next-intl/server";
import Price from "@/components/Price";
import { HOME_DELIVERY_COST_INTL, HOME_DELIVERY_COST_IL, PICKUP_CITIES, PICKUP_COST } from "@/config/shipping";
import { pickupCityLabel } from "@/lib/cities";

export default async function Shipping() {
  const [t, locale] = await Promise.all([getTranslations("Home.shipping"), getLocale()]);
  const cities = new Intl.ListFormat(locale, { type: "disjunction" }).format(
    PICKUP_CITIES.map((city) => pickupCityLabel(city, locale)),
  );

  const options = [
    { key: "pickup", text: cities, cost: PICKUP_COST },
    { key: "israel", text: t("israel.text"), cost: HOME_DELIVERY_COST_IL },
    { key: "abroad", text: t("abroad.text"), cost: HOME_DELIVERY_COST_INTL },
  ] as const;

  return (
    <section className="border-y border-line bg-surface py-12 md:py-16">
      <div data-reveal="" className="container-page">
        <h2 className="font-display text-2xl font-semibold text-ink md:text-3xl">{t("title")}</h2>
        <ul className="mt-6 grid divide-y divide-line md:mt-8 md:grid-cols-3 md:gap-8 md:divide-y-0">
          {options.map(({ key, text, cost }) => (
            <li key={key} className="flex items-start justify-between gap-6 py-4 md:block md:py-0">
              <div>
                <h3 className="font-semibold text-ink">{t(`${key}.title`)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
              </div>
              <p className="font-semibold text-ink md:mt-3 md:text-xl">
                {cost === 0 ? t("free") : <Price amount={cost} />}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
