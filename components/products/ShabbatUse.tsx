import { useTranslations } from "next-intl";

/**
 * States facts about the machine only. It must never say that a given coffee,
 * capsule or use is permitted: that ruling belongs to the visitor's rabbi.
 */
export default function ShabbatUse({ tsometApproval }: { tsometApproval?: string }) {
  const t = useTranslations("ProductDetail");

  return (
    <section aria-labelledby="shabbat-title" className="rounded-xl border border-line bg-sand p-6 md:p-8">
      <h2 id="shabbat-title" className="font-display text-2xl font-semibold">
        {t("shabbat_title")}
      </h2>
      <ul className="mt-4 list-disc space-y-2 ps-5 leading-relaxed marker:text-copper">
        <li>{t("shabbat_manual")}</li>
        <li>{t("shabbat_water")}</li>
        <li>{t("shabbat_rabbi")}</li>
      </ul>
      {tsometApproval && (
        <div className="mt-6 border-t border-line pt-6">
          <h3 className="font-semibold">
            {t.rich("tsomet_title", {
              number: tsometApproval,
              num: (chunks) => (
                <bdi dir="ltr" className="whitespace-nowrap">
                  {chunks}
                </bdi>
              ),
            })}
          </h3>
          <ol className="mt-3 list-decimal space-y-2 ps-5 leading-relaxed marker:text-copper">
            <li>{t("tsomet_vessel")}</li>
            <li>{t("tsomet_gauge")}</li>
          </ol>
        </div>
      )}
    </section>
  );
}
