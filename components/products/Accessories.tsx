import { useTranslations } from "next-intl";
import ProductCard from "@/components/ProductCard";
import { accessories } from "@/lib/products";

export default function Accessories() {
  const t = useTranslations("ProductsPage");

  return (
    <section aria-labelledby="accessories-title" className="mt-14 md:mt-20">
      <h2 id="accessories-title" className="font-display text-2xl font-semibold md:text-3xl">
        {t("accessories")}
      </h2>
      <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
        {accessories.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
