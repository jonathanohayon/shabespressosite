import { useTranslations } from "next-intl";

const TIPS = ["warm", "tight"] as const;
const STEPS = ["capsule", "water", "pump"] as const;
const BOX = ["machine", "manual", "hebrew"] as const;

/** General use only: what applies on Shabbat has its own block and certificate. */
export default function SopranoGuide() {
  const t = useTranslations("SopranoGuide");

  return (
    <>
      <section aria-labelledby="tips-title" className="mt-14 rounded-xl border border-copper bg-sand p-6 md:mt-20 md:p-8">
        <h2 id="tips-title" className="font-display text-2xl font-semibold">
          {t("tipsTitle")}
        </h2>
        <ol className="mt-5 grid gap-6 md:grid-cols-2 md:gap-12">
          {TIPS.map((tip, index) => (
            <li key={tip} className="flex gap-4">
              <span aria-hidden className="font-display text-4xl leading-none font-semibold text-copper">
                {index + 1}
              </span>
              <div>
                <h3 className="font-semibold">{t(`${tip}Title`)}</h3>
                <p className="mt-1 leading-relaxed">{t(tip)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <div className="mt-10 grid items-start gap-10 md:mt-14 md:grid-cols-2 md:gap-12 lg:gap-16">
        <section aria-labelledby="guide-title">
          <h2 id="guide-title" className="font-display text-2xl font-semibold">
            {t("title")}
          </h2>
          <ol className="mt-4 list-decimal space-y-3 ps-5 leading-relaxed marker:font-semibold marker:text-copper">
            {STEPS.map((step) => (
              <li key={step}>{t(step)}</li>
            ))}
          </ol>
          <p className="mt-4 leading-relaxed text-muted">{t("dose")}</p>
        </section>
        <section aria-labelledby="box-title">
          <h2 id="box-title" className="font-display text-2xl font-semibold">
            {t("boxTitle")}
          </h2>
          <ul className="mt-4 list-disc space-y-2 ps-5 leading-relaxed marker:text-copper">
            {BOX.map((item) => (
              <li key={item}>{t(item)}</li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
