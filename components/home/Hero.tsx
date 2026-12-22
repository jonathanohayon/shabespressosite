import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/navigation";

export default async function Hero() {
  const t = await getTranslations("Home.hero");

  return (
    <section className="bg-night">
      <div className="container-page grid items-center gap-6 pt-10 pb-6 md:grid-cols-[5fr_6fr] md:gap-12 md:py-10 lg:gap-16">
        <div>
          <h1 className="font-display text-4xl font-semibold leading-[1.12] text-balance text-paper sm:text-5xl lg:text-6xl">
            {t("title")}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-line">{t("text")}</p>
          <Link href="/products" className="btn-primary mt-7">
            {t("cta")}
          </Link>
        </div>
        {/* LCP element: preloaded, and visible from the first paint.
            Edge to edge on phones; never wider than the 1024 px source. */}
        <div className="-mx-5 md:mx-0">
          <Image
            src="/hero-soprano.jpg"
            alt={t("imageAlt")}
            width={1024}
            height={1024}
            preload
            fetchPriority="high"
            sizes="(min-width: 1152px) 560px, (min-width: 768px) 52vw, 100vw"
            className="photo-fade mx-auto h-auto w-full max-w-xl"
          />
        </div>
      </div>
    </section>
  );
}
