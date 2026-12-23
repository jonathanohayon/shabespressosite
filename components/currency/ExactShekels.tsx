"use client";

import { useTranslations } from "next-intl";
import Price from "@/components/Price";
import { useCurrency } from "@/context/CurrencyContext";

type Props = {
  shekels: number;
  /** "short": the amount alone. "charged" and "chargedCard": in the cart, by any means or by card only. */
  kind?: "short" | "exact" | "charged" | "chargedCard";
  className?: string;
};

/** The real price, in shekels, under a converted one. Nothing when prices are in shekels already. */
export default function ExactShekels({ shekels, kind = "short", className = "" }: Props) {
  const t = useTranslations("Payment.shekels");
  const { currency } = useCurrency();
  if (currency === "ILS") return null;
  const amount = () => <Price amount={shekels} />;
  return (
    <p className={`shop-price text-sm font-normal text-muted ${className}`}>
      {kind === "short" ? (
        <>
          <span className="sr-only">{t("label")} </span>
          {amount()}
        </>
      ) : (
        t.rich(kind, { amount })
      )}
    </p>
  );
}
