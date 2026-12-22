import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { BarytonCertificates } from "@/components/info/BarytonCertificates";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoCertificates" });
  return pageMetadata({ locale, path: "/certificates", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function CertificatesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoCertificates");
  const home = await getTranslations("Home.certificates");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <InfoSection id="baryton" title={home("baryton.title")}>
        <BarytonCertificates />
        <a
          href="/certificates/tsomet-baryton-sb1.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary mt-2"
        >
          {t("openTsomet")}
        </a>
        <p className="text-sm">{t("masked")}</p>
      </InfoSection>
      <InfoSection id="soprano-tenor" title={home("portable.title")}>
        <p className="text-ink">{home("portable.text")}</p>
        <p>{t("badatzRead")}</p>
        <a
          href="/certificates/badatz-ohel-moshe.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary mt-2"
        >
          {t("open")}
        </a>
      </InfoSection>
    </InfoPage>
  );
}
