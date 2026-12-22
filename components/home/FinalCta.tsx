import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/navigation";

export default async function FinalCta() {
  const t = await getTranslations("Home.final");

  return (
    <section className="section">
      <div data-reveal="" className="container-page flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
          <p className="mt-3 max-w-xl leading-relaxed text-muted">{t("text")}</p>
        </div>
        <Link href="/products" className="btn-primary shrink-0">
          {t("cta")}
        </Link>
      </div>
    </section>
  );
}
