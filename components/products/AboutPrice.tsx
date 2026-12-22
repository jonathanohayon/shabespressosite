"use client";

import { useLocale } from "next-intl";
import { useCatalog } from "@/context/CatalogContext";
import { toForeign } from "@/lib/exchange-rate";

/** Beside a price in shekels: "≈ $75" on the English pages, "≈ 65 €" on the French ones, while the shop has a rate to trust. */
export default function AboutPrice({ shekels }: { shekels: number }) {
  const { rates } = useCatalog();
  const locale = useLocale();
  const rate = locale === "en" ? rates?.USD : locale === "fr" ? rates?.EUR : null;
  if (!rate) return null;
  const amount = toForeign(shekels, rate);
  return (
    <span className="whitespace-nowrap font-sans text-sm font-normal text-muted">
      ≈ {locale === "en" ? `$${amount.toLocaleString("en-US")}` : `${amount.toLocaleString("fr-FR")}\u00a0€`}
    </span>
  );
}
