import { useTranslations } from "next-intl";
import { INSTALMENTS } from "@/config/payment-methods";

/** "or 3 payments of ₪640", for machines above the threshold. Off while INSTALMENTS is null. */
export default function InstalmentsLine({ price }: { price: number }) {
  const t = useTranslations("Payment");
  if (!INSTALMENTS || price < INSTALMENTS.minPrice) return null;
  const { count } = INSTALMENTS;

  return (
    <p className="mt-1 text-muted">
      {t("instalments", { count, amount: `₪${Math.ceil(price / count).toLocaleString("en-US")}` })}
    </p>
  );
}
