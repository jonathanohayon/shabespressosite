import Image from "next/image";
import { getTranslations } from "next-intl/server";
import Price from "@/components/Price";
import { Link } from "@/lib/navigation";
import { products } from "@/lib/products";
import Arrow from "./Arrow";

export default async function Machines() {
  const t = await getTranslations("Home.machines");

  return (
    <section className="section border-t border-line bg-surface">
      <div className="container-page">
        <h2 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">{t("title")}</h2>
        <ul className="mt-10 grid gap-12 md:mt-12 md:grid-cols-3 md:gap-8">
          {products.map(({ slug, name, price, originalPrice, image }) => (
            <li key={slug} className="group relative flex flex-col">
              <Image
                src={image}
                alt=""
                width={800}
                height={800}
                sizes="(min-width: 1152px) 350px, (min-width: 768px) 30vw, calc(100vw - 2.5rem)"
                className="aspect-square w-full rounded-xl border border-line object-cover"
              />
              <h3 className="mt-5 font-display text-2xl font-semibold text-ink">
                {/* The stretched link makes the whole card clickable. */}
                <Link href={`/products/${slug}`} className="after:absolute after:inset-0">
                  {name}
                </Link>
              </h3>
              {t.has(`for.${slug}`) && (
                <p className="mt-2 leading-relaxed text-muted">{t(`for.${slug}`)}</p>
              )}
              <div className="mt-auto flex items-center justify-between gap-4 pt-5">
                <p className="flex items-baseline gap-2">
                  <Price amount={price} className="text-xl text-ink" />
                  {originalPrice > price && (
                    <s className="text-sm text-muted">
                      <span className="sr-only">{t("oldPrice")} </span>
                      <Price amount={originalPrice} />
                    </s>
                  )}
                </p>
                <span
                  className="inline-flex items-center gap-2 font-semibold text-copper group-hover:text-copper-dark"
                  aria-hidden="true"
                >
                  {t("view")}
                  <Arrow />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
