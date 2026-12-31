import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { PickupLink } from "@/components/pickup/PickupList";
import { deliveryFacts } from "@/components/info/deliveryFacts";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoShipping" });
  return pageMetadata({ locale, path: "/shipping-returns", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function ShippingReturnsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoShipping");
  const { hasPickup, ownFees, ...facts } = await deliveryFacts(locale);
  const ownNames = new Intl.ListFormat(locale, { type: "disjunction" }).format(ownFees.map(({ name }) => name));

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      {hasPickup && (
        <InfoSection title={t("pickupTitle")}>
          <p>{t("pickup", facts)}</p>
          <PickupLink className="inline-flex min-h-11 items-center text-copper underline underline-offset-4" />
        </InfoSection>
      )}
      <InfoSection id="delivery" title={t("homeTitle")}>
        <dl>
          {[
            [t("israel"), facts.priceIsrael],
            [t("abroad"), facts.priceAbroad],
            ...ownFees.map(({ name, price }) => [t("abroadOwn", { name }), price]),
            [t("accessories"), facts.priceAccessories],
          ].map(([label, price]) => (
            <div key={label} className="flex justify-between gap-4 py-1.5 text-ink">
              <dt>{label}</dt>
              <dd className="font-semibold"><bdi>{price}</bdi></dd>
            </div>
          ))}
        </dl>
        {ownFees.length > 0 && <p>{t("abroadNote", { names: ownNames })}</p>}
        {facts.withCustoms && <p>{t("customsNote", { names: facts.withCustoms })}</p>}
        <p>{t("accessoriesNote")}</p>
        <p>{t("time")}</p>
      </InfoSection>
      <InfoSection id="warranty" title={t("warrantyTitle")}>
        <p>{t("warranty")}</p>
      </InfoSection>
      <InfoSection id="cancel" title={t("returnsTitle")}>
        <p>{t("returns")}</p>
        <p>{t("returnsHow")}</p>
        <p>{t("returnsFee")}</p>
        <p>{t("returnsFault")}</p>
        <p>{t("returnsRefund")}</p>
        <p>{t("returnsExtended")}</p>
        <ContactLinks />
      </InfoSection>
    </InfoPage>
  );
}
