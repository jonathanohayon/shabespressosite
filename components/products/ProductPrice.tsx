import { useTranslations } from "next-intl";
import Price from "@/components/Price";

type Props = { price: number; originalPrice: number; className?: string };

/** Current price, with the original one crossed out only when it is higher. */
export default function ProductPrice({ price, originalPrice, className = "text-xl" }: Props) {
  const t = useTranslations("ProductDetail");
  const reduced = originalPrice > price;

  return (
    <p className="flex flex-wrap items-baseline gap-x-3">
      {reduced && <span className="sr-only">{t("price")}</span>}
      <Price amount={price} className={`text-ink ${className}`} />
      {reduced && (
        <>
          <span className="sr-only">{t("oldPrice")}</span>
          <s className="text-muted">
            <Price amount={originalPrice} />
          </s>
        </>
      )}
    </p>
  );
}
