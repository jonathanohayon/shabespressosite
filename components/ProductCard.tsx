import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import AddToCartButton from "@/components/products/AddToCartButton";
import ProductPrice from "@/components/products/ProductPrice";
import { Link } from "@/lib/navigation";
import { localizeProduct, type Product } from "@/lib/products";

type Props = {
  product: Product;
  /** Heading level that fits the page outline. */
  heading?: "h2" | "h3";
  /** Position in the grid. Accepted for existing callers, no longer used. */
  index?: number;
};

export default function ProductCard({ product, heading: Heading = "h3" }: Props) {
  const t = useTranslations("ProductDetail");
  const { name, slug, image, price, originalPrice, description } = localizeProduct(product, useLocale());
  const href = `/products/${slug}`;

  return (
    <article className="card flex h-full flex-col overflow-hidden">
      {/* The name below is the accessible link; this one is for the pointer. */}
      <Link href={href} tabIndex={-1} aria-hidden className="relative block aspect-square bg-sand">
        <Image
          src={image}
          alt=""
          fill
          sizes="(min-width: 1024px) 22rem, (min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </Link>
      <div className="flex flex-1 flex-col p-6">
        <Heading className="font-display text-2xl font-semibold">
          <Link href={href} className="transition-colors hover:text-copper">
            {name}
          </Link>
        </Heading>
        <p className="mt-2 mb-5 leading-relaxed text-muted">{description}</p>
        <div className="mt-auto">
          <ProductPrice price={price} originalPrice={originalPrice} />
          <div className="mt-5 flex flex-col gap-3">
            <AddToCartButton slug={slug} />
            <Link href={href} className="btn-secondary" aria-label={t("viewNamed", { name })}>
              {t("view")}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
