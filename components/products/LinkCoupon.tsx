"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { PromoWhy } from "@/components/cart/PromoCode";
import { usePromo } from "@/components/cart/use-promo";
import ShopPrice from "@/components/currency/ShopPrice";
import Price from "@/components/Price";
import { useCatalog } from "@/context/CatalogContext";
import { useCurrency } from "@/context/CurrencyContext";
import { applyCoupon } from "@/lib/coupons/discount";
import { codeInLink, saveCode } from "@/lib/coupons/link";

/** For a buyer who came with a coupon link: the price with the code, which the cart then applies by itself. */
export default function LinkCoupon({ slug, className = "" }: { slug: string; className?: string }) {
  const t = useTranslations("Promo");
  const machine = useCatalog().products.find((p) => p.slug === slug);
  const { currency, rate } = useCurrency();
  const id = machine?.id;
  const { rule, refusal, apply } = usePromo();
  const asked = useRef(false);

  useEffect(() => {
    const code = codeInLink(window.location.search);
    if (!code || !id || asked.current) return;
    asked.current = true;
    // Before the answer: the buyer may already be on the way to the cart.
    saveCode(code);
    void apply(code, [{ id, quantity: 1 }]);
  }, [id, apply]);

  if (!machine?.available || (!rule && !refusal)) return null;
  const lines = [{ id: machine.id, price: machine.price, quantity: 1 }];
  const result = rule && applyCoupon(rule, lines, null);
  // Converted like in the cart, which rounds the discount and not the price.
  const converted = rule && rate ? applyCoupon(rule, lines, null, rate) : null;
  const why = result && !result.ok ? result : refusal;

  return (
    <div role="status" className={`rounded-lg border bg-surface px-4 py-3 ${why ? "border-line" : "border-copper"} ${className}`}>
      {why ? (
        <p>{why.reason === "not_valid" ? t("linkOver") : <PromoWhy {...why} />}</p>
      ) : (
        <>
          <p className="text-sm">
            {t.rich("applied", { code: () => <bdi className="font-semibold break-all">{rule?.code}</bdi> })}
          </p>
          <p className="mt-1 text-lg font-semibold">
            {result?.ok && result.amounts.discount > 0
              ? t.rich("linkPrice", {
                  price: () =>
                    converted?.ok ? (
                      <><Price amount={converted.amounts.total} currency={currency} about /> (<Price amount={result.amounts.total} />)</>
                    ) : (
                      <Price amount={result.amounts.total} />
                    ),
                  was: () => <ShopPrice shekels={machine.price} />,
                })
              : t("freeShipping")}
          </p>
          <p className="mt-1 text-sm text-muted">{t("linkCart")}</p>
        </>
      )}
    </div>
  );
}
