import { getTranslations } from "next-intl/server";
import { BarytonCertificates } from "@/components/info/BarytonCertificates";
import { Link } from "@/lib/navigation";
import Arrow from "./Arrow";

export default async function Certificates() {
  const t = await getTranslations("Home.certificates");

  return (
    <section id="certificates" className="section bg-sand">
      <div className="container-page grid gap-10 md:grid-cols-[1fr_2fr] md:gap-16">
        <h2 data-reveal="" className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
        <div data-reveal="">
          <h3 className="text-lg font-semibold text-ink">{t("baryton.title")}</h3>
          <BarytonCertificates />
          <div className="mt-8 border-t border-ink/20 pt-8">
            <h3 className="text-lg font-semibold text-ink">{t("portable.title")}</h3>
            <p className="mt-2 leading-relaxed text-ink">{t("portable.text")}</p>
          </div>
          <Link
            href="/certificates"
            className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-copper hover:text-copper-dark"
          >
            {t("all")}
            <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
