"use client";

import { useLocale } from "next-intl";
import { useCatalog } from "@/context/CatalogContext";
import { toForeign } from "@/lib/exchange-rate";
import { formatPrice } from "@/lib/format-price";

/** Beside a price in shekels: "≈ $75" on the English pages, "≈ 65 €" on the French ones, while the shop has a rate to trust. */
export default function AboutPrice({ shekels }: { shekels: number }) {
  const { rates } = useCatalog();
  const locale = useLocale();
  if (locale !== "en" && locale !== "fr") return null;
  const currency = locale === "en" ? "USD" : "EUR";
  const rate = rates?.[currency];
  if (!rate) return null;
  return (
    <span className="whitespace-nowrap font-sans text-sm font-normal text-muted">≈ {formatPrice(toForeign(shekels, rate), currency, locale)}</span>
  );
}
