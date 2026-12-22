import { useTranslations } from "next-intl";
import { Link } from "@/lib/navigation";

/**
 * States facts about the machine and its certificate only. It must never say
 * that a given coffee or capsule is permitted: our certificates cover the machine.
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
      </ul>
      {tsometApproval && (
        <div className="mt-6 border-t border-line pt-6">
          <h3 className="font-semibold">
            {t.rich("tsomet_title", {
              number: () => (
                <bdi dir="ltr" className="whitespace-nowrap">
                  {tsometApproval}
                </bdi>
              ),
            })}
          </h3>
          <ol className="mt-3 list-decimal space-y-2 ps-5 leading-relaxed marker:text-copper">
            <li>{t("tsomet_vessel")}</li>
            <li>{t("tsomet_gauge")}</li>
            <li>{t("tsomet_idle")}</li>
          </ol>
          <p className="mt-4 text-muted">{t("tsomet_valid")}</p>
        </div>
      )}
      <Link
        href={tsometApproval ? "/certificates#baryton" : "/certificates#soprano-tenor"}
        className="mt-4 inline-flex min-h-11 items-center text-copper underline underline-offset-4 hover:text-copper-dark"
      >
        {t("certificate_link")}
      </Link>
    </section>
  );
}
