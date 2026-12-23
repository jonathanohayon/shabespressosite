"use client";

import Price from "@/components/Price";
import { useCurrency } from "@/context/CurrencyContext";
import { toForeign } from "@/lib/exchange-rate";

type Props = {
  shekels: number;
  /** In a sentence: the exact price in brackets after a converted one. */
  exact?: boolean;
  className?: string;
};

/** A price of the shop in the buyer's currency: "₪295", or "≈ $75" since the shop's prices are in shekels. */
export default function ShopPrice({ shekels, exact = false, className }: Props) {
  const { currency, rate } = useCurrency();
  if (!rate) return <Price amount={shekels} className={className} />;
  return (
    <>
      <Price amount={toForeign(shekels, rate)} currency={currency} about className={className} />
      {exact && <> (<Price amount={shekels} />)</>}
    </>
  );
}
