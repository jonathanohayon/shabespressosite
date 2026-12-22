import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { CONTACT_EMAIL, PHONE, SOCIAL_LINKS } from "@/components/info/contact";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoContact" });
  return pageMetadata({ locale, path: "/contact", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoContact");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <div className="pb-10">
        <ContactLinks />
      </div>
      <InfoSection title={t("emailTitle")}>
        <p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex min-h-11 items-center break-all text-copper underline underline-offset-4">
            <bdi>{CONTACT_EMAIL}</bdi>
          </a>
        </p>
      </InfoSection>
      <InfoSection title={t("phoneTitle")}>
        <p>
          <a href={PHONE.href} className="inline-flex min-h-11 items-center text-copper underline underline-offset-4">
            <bdi dir="ltr">{PHONE.display}</bdi>
          </a>
        </p>
      </InfoSection>
      <InfoSection title={t("addressTitle")}>
        <p>{t("address")}</p>
      </InfoSection>
      <InfoSection title={t("socialTitle")}>
        <p className="flex gap-6">
          {SOCIAL_LINKS.map(({ name, href }) => (
            <a
              key={name}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-copper underline underline-offset-4"
            >
              {name}
            </a>
          ))}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
