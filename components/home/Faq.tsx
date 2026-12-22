import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/navigation";
import Arrow from "./Arrow";

const QUESTIONS = ["power", "coffee", "shabbat", "choose", "delivery", "warranty"] as const;

export default async function Faq() {
  const t = await getTranslations("Home.faq");

  return (
    <section className="section">
      <div className="container-page grid gap-8 md:grid-cols-[1fr_2fr] md:gap-16">
        <div data-reveal="">
          <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
          <Link
            href="/faq"
            className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-copper hover:text-copper-dark"
          >
            {t("all")}
            <Arrow />
          </Link>
        </div>
        <div data-reveal="" className="border-t border-line">
          {QUESTIONS.map((key) => (
            <details key={key} className="group border-b border-line">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 text-start font-semibold text-ink hover:text-copper [&::-webkit-details-marker]:hidden">
                {t(`${key}.q`)}
                <svg
                  className="shrink-0 text-copper transition-transform duration-200 group-open:rotate-45"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M8 2v12M2 8h12" />
                </svg>
              </summary>
              <p className="max-w-prose pb-6 leading-relaxed text-muted">{t(`${key}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
