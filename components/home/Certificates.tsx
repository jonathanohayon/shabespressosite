import { getTranslations } from "next-intl/server";

export default async function Certificates() {
  const t = await getTranslations("Home.certificates");

  return (
    <section className="section bg-sand">
      <div className="container-page grid gap-10 md:grid-cols-[1fr_2fr] md:gap-16">
        <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
        <div>
          <h3 className="text-lg font-semibold text-ink">{t("baryton.title")}</h3>
          <p className="mt-2 leading-relaxed text-ink">
            {t.rich("baryton.text", {
              // Keeps the approval number in reading order inside Hebrew text.
              num: (chunks) => (
                <bdi dir="ltr" className="whitespace-nowrap font-semibold">
                  {chunks}
                </bdi>
              ),
            })}
          </p>
          <p className="mt-5 text-ink">{t("baryton.conditions")}</p>
          <ul className="mt-2 list-disc space-y-2 ps-5 leading-relaxed text-ink marker:text-copper">
            <li>{t("baryton.vessel")}</li>
            <li>{t("baryton.gauge")}</li>
            <li>{t("baryton.idle")}</li>
          </ul>
          <p className="mt-4 text-muted">{t("baryton.valid")}</p>
          <div className="mt-8 border-t border-ink/20 pt-8">
            <h3 className="text-lg font-semibold text-ink">{t("portable.title")}</h3>
            <p className="mt-2 leading-relaxed text-ink">{t("portable.text")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
