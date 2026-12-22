"use client";

import { useTranslations } from "next-intl";
import Price from "@/components/Price";
import { useCatalog } from "@/context/CatalogContext";
import AboutDollars from "./AboutDollars";

type Props = {
  slug: string;
  className?: string;
  /** Say when the machine is off sale, where no buy button does. */
  showStatus?: boolean;
};

/** Today's price; during a sale, also the usual price crossed out and the saving. */
export default function ProductPrice({ slug, className = "text-xl", showStatus = false }: Props) {
  const t = useTranslations("ProductDetail");
  const product = useCatalog().products.find((p) => p.slug === slug);
  if (!product) return null;
  const { price, originalPrice } = product;
  const status = showStatus && !product.available && <p className="mt-1 text-sm text-muted">{t("backSoon")}</p>;

  if (originalPrice <= price) {
    return (
      <div>
        <Price amount={price} className={`text-ink ${className}`} /> <AboutDollars shekels={price} />
        {status}
      </div>
    );
  }
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="sr-only">{t("price")}</span>
        <Price amount={price} className={`text-ink ${className}`} />
        <span className="sr-only">{t("oldPrice")}</span>
        <s className="text-muted">
          <Price amount={originalPrice} />
        </s>
        <AboutDollars shekels={price} />
      </p>
      <p className="mt-1 text-sm font-medium text-copper">
        {t.rich("saving", { amount: () => <Price amount={originalPrice - price} /> })}
      </p>
      {status}
    </div>
  );
}
