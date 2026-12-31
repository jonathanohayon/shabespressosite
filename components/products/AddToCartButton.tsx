"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCart } from "@/context/CartContext";
import { useCatalog } from "@/context/CatalogContext";
import { useRouter } from "@/lib/navigation";
import { getProductBySlug, productName } from "@/lib/products";

type Props = { slug: string; className?: string; id?: string };

/** Adds one unit, then opens the cart. A machine that is off sale says so instead. */
export default function AddToCartButton({ slug, className = "", id }: Props) {
  const { addItem } = useCart();
  const router = useRouter();
  const t = useTranslations("ProductDetail");
  const locale = useLocale();
  const sellable = useCatalog().products.find((p) => p.slug === slug);
  const product = getProductBySlug(slug);
  if (!product) return null;
  if (sellable && !sellable.available)
    return (
      <p
        id={id}
        className={`flex min-h-12 items-center justify-center rounded-lg border border-line bg-sand px-7 py-3 text-center font-semibold text-muted ${className}`}
      >
        {t("backSoon")}
      </p>
    );

  return (
    <button
      id={id}
      type="button"
      className={`btn-primary ${className}`}
      aria-label={t("addNamed", { name: productName(product, locale) })}
      onClick={() => {
        addItem(product);
        router.push("/cart");
      }}
    >
      {t("add")}
    </button>
  );
}
