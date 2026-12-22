import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/navigation";

export default async function Hero() {
  const t = await getTranslations("Home.hero");

  return (
    <section className="container-page grid items-center gap-8 pt-8 pb-12 md:grid-cols-[5fr_6fr] md:gap-12 md:py-14 lg:gap-16">
      <div>
        <h1 className="font-display text-4xl font-semibold leading-[1.12] text-balance text-ink sm:text-5xl lg:text-6xl">
          {t("title")}
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">{t("text")}</p>
        <Link href="/products" className="btn-primary mt-7">
          {t("cta")}
        </Link>
      </div>
      {/* LCP element: preloaded, and visible from the first paint. */}
      <Image
        src="/home-hero.jpg"
        alt={t("imageAlt")}
        width={1080}
        height={960}
        preload
        fetchPriority="high"
        sizes="(min-width: 1152px) 560px, (min-width: 768px) 52vw, calc(100vw - 2.5rem)"
        className="h-auto w-full rounded-xl"
      />
    </section>
  );
}
