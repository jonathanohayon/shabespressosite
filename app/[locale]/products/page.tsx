import { getTranslations } from "next-intl/server";
import { products } from "@/lib/products";
import ProductCard from "@/components/ProductCard";

export default async function ProductsPage() {
  const t = await getTranslations("ProductsPage");

  return (
    <div className="min-h-screen bg-white pt-28 pb-16">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-4">Shabespresso</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#1c0f08] mb-4">
            {t("title")}
          </h1>
          <p className="text-[#7a5c45] text-lg">{t("subtitle")}</p>
          <div className="h-px w-24 mx-auto mt-6 bg-gradient-to-r from-transparent via-[#c4521a] to-transparent" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={product} index={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
