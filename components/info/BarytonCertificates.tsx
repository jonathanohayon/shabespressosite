import { getTranslations } from "next-intl/server";

/** The certificates of the Baryton; Tsomet always with its conditions and end date. */
export async function BarytonCertificates() {
  const t = await getTranslations("Home.certificates.baryton");
  return (
    <>
      <p className="mt-2 leading-relaxed text-ink">
        {t.rich("text", {
          // Keeps the approval number in reading order inside Hebrew text.
          num: (chunks) => (
            <bdi dir="ltr" className="whitespace-nowrap font-semibold">
              {chunks}
            </bdi>
          ),
        })}
      </p>
      <p className="mt-5 text-ink">{t("conditions")}</p>
      <ul className="mt-2 list-disc space-y-2 ps-5 leading-relaxed text-ink marker:text-copper">
        <li>{t("vessel")}</li>
        <li>{t("gauge")}</li>
        <li>{t("idle")}</li>
      </ul>
      <p className="mt-4 text-muted">{t("valid")}</p>
      <p className="mt-4 text-ink">{t("badatz")}</p>
    </>
  );
}
