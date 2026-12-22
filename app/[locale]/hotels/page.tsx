import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { Link } from "@/lib/navigation";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoHotels" });
  return pageMetadata({ locale, path: "/hotels", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function HotelsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoHotels");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <InfoSection title={t("problemTitle")}>
        <p>{t("problem")}</p>
      </InfoSection>
      <InfoSection title={t("machineTitle")}>
        <p>{t("machine")}</p>
        <Link href="/certificates" className="inline-flex min-h-11 items-center text-copper underline underline-offset-4">
          {t("certificates")}
        </Link>
      </InfoSection>
      <InfoSection title={t("contactTitle")}>
        <p>{t("contact")}</p>
        <ContactLinks />
      </InfoSection>
    </InfoPage>
  );
}
