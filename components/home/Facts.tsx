import { getTranslations } from "next-intl/server";

const FACTS = ["power", "coffee", "warranty"] as const;

export default async function Facts() {
  const t = await getTranslations("Home.facts");

  return (
    <section aria-label={t("label")} className="border-y border-line bg-surface">
      <ul className="container-page grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
        {FACTS.map((key) => (
          <li key={key} className="py-5 md:px-8 md:py-8 md:first:ps-0 md:last:pe-0">
            <p className="font-semibold text-ink">{t(`${key}.title`)}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t(`${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
