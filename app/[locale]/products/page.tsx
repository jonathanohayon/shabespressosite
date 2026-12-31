import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Accessories from "@/components/products/Accessories";
import ProductCard from "@/components/ProductCard";
import { machines } from "@/lib/products";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ProductsPage" });
  return pageMetadata({ locale, path: "/products", title: t("metaTitle"), description: t("metaDescription") });
}

export default async function ProductsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("ProductsPage");

  return (
    <div className="container-page py-12 md:py-20">
      <header className="mb-10 max-w-2xl md:mb-14">
        <h1 className="font-display text-4xl font-semibold md:text-5xl">{t("title")}</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">{t("subtitle")}</p>
      </header>
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
        {machines.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} heading="h2" />
          </li>
        ))}
      </ul>
      <Accessories />
    </div>
  );
}
