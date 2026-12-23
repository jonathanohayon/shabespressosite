import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { ContactLinks } from "@/components/info/ContactLinks";
import { InfoPage } from "@/components/info/InfoPage";
import { deliveryFacts } from "@/components/info/deliveryFacts";

const QUESTIONS = ["power", "coffee", "shabbat", "permitted", "delivery", "pickup", "warranty", "returns"] as const;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "InfoFaq" });
  return pageMetadata({ locale, path: "/faq", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function FaqPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("InfoFaq");
  const { hasPickup, ownFees, ...facts } = await deliveryFacts(locale);

  return (
    <InfoPage title={t("title")} intro={t("intro")}>
      <div className="mb-10 border-b border-line">
        {QUESTIONS.filter((key) => key !== "pickup" || hasPickup).map((key) => (
          <details key={key} className="group border-t border-line">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium text-ink transition-colors hover:text-copper [&::-webkit-details-marker]:hidden">
              {t(`${key}.q`)}
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"
                className="shrink-0 text-copper transition-transform duration-200 group-open:rotate-45">
                <path d="M10 4v12M4 10h12" />
              </svg>
            </summary>
            <p className="pb-6 pe-9 leading-relaxed text-muted">
              {t(`${key}.a`, facts)}
              {key === "delivery" && ownFees.map((own) => ` ${t("deliveryOwn", own)}`)}
            </p>
          </details>
        ))}
      </div>
      <h2 className="mb-2 font-display text-2xl text-ink">{t("moreTitle")}</h2>
      <ContactLinks />
    </InfoPage>
  );
}
