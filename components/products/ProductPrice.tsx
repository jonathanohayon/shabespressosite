"use client";

import { useTranslations } from "next-intl";
import ExactShekels from "@/components/currency/ExactShekels";
import ShopPrice from "@/components/currency/ShopPrice";
import Price from "@/components/Price";
import { useCatalog } from "@/context/CatalogContext";
import { useCurrency } from "@/context/CurrencyContext";
import { toForeign } from "@/lib/exchange-rate";

type Props = {
  slug: string;
  className?: string;
  /** Say when the machine is off sale, where no buy button does. */
  showStatus?: boolean;
  /** Say in words that the price in shekels is the exact one. */
  exact?: boolean;
};

/** Today's price; during a sale, also the usual price crossed out and the saving. */
export default function ProductPrice({ slug, className = "text-xl", showStatus = false, exact = false }: Props) {
  const t = useTranslations("ProductDetail");
  const { currency, rate } = useCurrency();
  const product = useCatalog().products.find((p) => p.slug === slug);
  if (!product) return null;
  const { price, originalPrice } = product;
  const status = showStatus && !product.available && <p className="mt-1 text-sm text-muted">{t("backSoon")}</p>;

  const charged = <ExactShekels shekels={price} kind={exact ? "exact" : "short"} className={exact ? "mt-1" : ""} />;

  if (originalPrice <= price) {
    return (
      <div>
        <ShopPrice shekels={price} className={`text-ink ${className}`} />
        {charged}
        {status}
      </div>
    );
  }
  // The difference between the two prices on screen, each rounded up.
  const saving = rate ? toForeign(originalPrice, rate) - toForeign(price, rate) : originalPrice - price;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="sr-only">{t("price")}</span>
        <ShopPrice shekels={price} className={`text-ink ${className}`} />
        <span className="sr-only">{t("oldPrice")}</span>
        <s className="text-muted">
          <ShopPrice shekels={originalPrice} />
        </s>
      </p>
      {charged}
      <p className="mt-1 text-sm font-medium text-copper">
        {t.rich("saving", { amount: () => <Price amount={saving} currency={currency} about={rate !== null} /> })}
      </p>
      {status}
    </div>
  );
}
