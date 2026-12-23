import { getLocale, getTranslations } from "next-intl/server";
import ExactShekels from "@/components/currency/ExactShekels";
import ShopPrice from "@/components/currency/ShopPrice";
import { pickLocale } from "@/config/locales";
import { PICKUP_COST } from "@/config/shipping";
import { getPublicCatalog } from "@/lib/catalog";

export default async function Shipping() {
  const [t, locale, { delivery, pickupPoints, products }] = await Promise.all([
    getTranslations("Home.shipping"),
    getLocale(),
    getPublicCatalog(),
  ]);
  const cities = new Intl.ListFormat(locale, { type: "disjunction" }).format(
    pickupPoints.map(({ name }) => name[pickLocale(locale)]),
  );

  const ownFees = products.filter(({ deliveryAbroad }) => deliveryAbroad !== null);

  const options = [
    ...(cities ? [{ key: "pickup", text: cities, cost: PICKUP_COST } as const] : []),
    { key: "israel", text: t("israel.text"), cost: delivery.israel },
    { key: "abroad", text: t("abroad.text"), cost: delivery.international },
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
                {key === "abroad" &&
                  ownFees.map(({ id, name, deliveryAbroad }) => (
                    <p key={id} className="mt-1 text-sm leading-relaxed text-muted">
                      {t.rich("abroad.own", { name, price: () => <ShopPrice shekels={deliveryAbroad ?? 0} exact /> })}
                    </p>
                  ))}
              </div>
              <div className="text-end font-semibold text-ink md:mt-3 md:text-start md:text-xl">
                {cost === 0 ? t("free") : <ShopPrice shekels={cost} />}
                {cost > 0 && <ExactShekels shekels={cost} />}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
