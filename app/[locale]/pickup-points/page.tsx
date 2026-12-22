import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage } from "@/components/info/InfoPage";
import { PickupList } from "@/components/pickup/PickupList";
import { getPublicCatalog } from "@/lib/catalog";
import { hasDetails } from "@/lib/pickup";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "PickupPoint" });
  const { pickupPoints } = await getPublicCatalog();
  return {
    ...pageMetadata({ locale, path: "/pickup-points", title: t("metaTitle"), description: t("metaDescription") }),
    // Nothing worth finding until the shop has filled in a point.
    ...(pickupPoints.some(hasDetails) ? {} : { robots: { index: false } }),
  };
}

export default async function PickupPointsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("PickupPoint");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <PickupList />
      <div className="border-t border-line pt-5">
        <ContactLinks />
      </div>
    </InfoPage>
  );
}
