import { getTranslations } from "next-intl/server";

const STEPS = ["water", "coffee", "press"] as const;

export default async function Steps() {
  const t = await getTranslations("Home.steps");

  return (
    <section className="section">
      <div className="container-page">
        <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
        <ol className="mt-10 grid gap-8 md:mt-12 md:grid-cols-3 md:gap-10">
          {STEPS.map((key, i) => (
            <li key={key} className="flex gap-5 border-t border-ink pt-5 md:block">
              <span className="w-6 shrink-0 font-display text-4xl leading-none text-copper" aria-hidden="true">
                {i + 1}
              </span>
              <div className="md:mt-5">
                <h3 className="text-lg font-semibold text-ink">{t(`${key}.title`)}</h3>
                <p className="mt-2 leading-relaxed text-muted">{t(`${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-ink">{t("rabbi")}</p>
      </div>
    </section>
  );
}
