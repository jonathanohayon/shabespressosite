import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoPrivacy" });
  return pageMetadata({ locale, path: "/privacy", title: t("metaTitle"), description: t("metaDescription") });
}

/** Every line describes what the code does: change it here when the code changes. */
const SECTIONS = [
  { title: "whoTitle", texts: ["who1"] },
  { title: "orderTitle", texts: ["order1", "order2"] },
  { title: "whyTitle", texts: ["why1"] },
  { title: "receivesTitle", list: ["hyp", "paypal", "yeshinvoice", "pickup", "delivery", "resend", "railway"] },
  { title: "cardTitle", texts: ["card1"] },
  { title: "browserTitle", texts: ["browser1", "browser2", "browser3"] },
  { title: "whatsappTitle", texts: ["whatsapp1", "whatsapp2"] },
  { title: "keepTitle", texts: ["keep1", "keep2", "keep3"] },
  { title: "emailsTitle", texts: ["emails1"] },
  { title: "rightsTitle", texts: ["rights1"] },
] as const;

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoPrivacy");

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      {SECTIONS.map((section) => (
        <InfoSection key={section.title} title={t(section.title)}>
          {"list" in section ? (
            <ul className="list-disc space-y-2 ps-5 marker:text-copper">
              {section.list.map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ul>
          ) : (
            section.texts.map((key) => <p key={key}>{t(key)}</p>)
          )}
        </InfoSection>
      ))}
      <ContactLinks />
    </InfoPage>
  );
}
