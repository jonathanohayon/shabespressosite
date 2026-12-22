"use client";

import { useTranslations } from "next-intl";
import { useCart } from "@/context/CartContext";
import { useRouter } from "@/lib/navigation";
import { getProductBySlug } from "@/lib/products";

type Props = { slug: string; className?: string; id?: string };

/** Adds one unit, then opens the cart. */
export default function AddToCartButton({ slug, className = "", id }: Props) {
  const { addItem } = useCart();
  const router = useRouter();
  const t = useTranslations("ProductDetail");
  const product = getProductBySlug(slug);
  if (!product) return null;

  return (
    <button
      id={id}
      type="button"
      className={`btn-primary ${className}`}
      aria-label={t("addNamed", { name: product.name })}
      onClick={() => {
        addItem(product);
        router.push("/cart");
      }}
    >
      {t("add")}
    </button>
  );
}
