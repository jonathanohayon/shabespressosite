import { useTranslations } from "next-intl";

const STEPS = ["warm", "capsule", "water", "pump"] as const;
const BOX = ["machine", "manual", "hebrew"] as const;

/** General use only: what applies on Shabbat has its own block and certificate. */
export default function SopranoGuide() {
  const t = useTranslations("SopranoGuide");

  return (
    <div className="mt-14 grid items-start gap-10 md:mt-20 md:grid-cols-2 md:gap-12 lg:gap-16">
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
  );
}
