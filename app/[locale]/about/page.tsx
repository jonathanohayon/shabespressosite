import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { Link } from "@/lib/navigation";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoAbout" });
  return pageMetadata({ locale, path: "/about", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoAbout");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <InfoSection title={t("machinesTitle")}>
        <p>{t("machines")}</p>
      </InfoSection>
      <InfoSection title={t("shabbatTitle")}>
        <p>{t("shabbat")}</p>
      </InfoSection>
      <InfoSection title={t("serviceTitle")}>
        <p>{t("service")}</p>
      </InfoSection>
      <Link href="/products" className="btn-primary mt-2">{t("cta")}</Link>
    </InfoPage>
  );
}
