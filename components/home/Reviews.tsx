import { useLocale, useTranslations } from "next-intl";

const REVIEWS = ["klein", "dahan", "touitou"] as const;

/**
 * Real customers, quoted word for word from the old shop; the English text is
 * the original. They gave no score, so no stars and no review markup for search.
 */
export default function Reviews() {
  const t = useTranslations("Home.reviews");
  const translated = useLocale() !== "en";

  return (
    <section className="section">
      <div className="container-page">
        <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
        <ul className="mt-10 grid gap-10 md:mt-12 md:grid-cols-3 md:gap-8">
          {REVIEWS.map((key, i) => (
            <li
              key={key}
              data-reveal=""
              style={{ "--delay": `${i * 90}ms` } as React.CSSProperties}
              className="border-t border-ink pt-5"
            >
              <figure className="flex h-full flex-col">
                <blockquote className="leading-relaxed text-ink">{t(`${key}.text`)}</blockquote>
                <figcaption className="mt-auto pt-5">
                  <span className="font-semibold text-ink">
                    <bdi>{t(`${key}.name`)}</bdi>
                  </span>
                  <span className="block text-sm text-muted">{t(`${key}.city`)}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        {translated && <p className="mt-8 text-sm text-muted">{t("translated")}</p>}
      </div>
    </section>
  );
}
