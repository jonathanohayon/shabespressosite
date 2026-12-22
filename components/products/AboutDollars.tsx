"use client";

import { useLocale } from "next-intl";
import { useCatalog } from "@/context/CatalogContext";
import { toDollars } from "@/lib/exchange-rate";

/** "≈ $75" beside a price in shekels, on the English pages, while the shop has a rate to trust. */
export default function AboutDollars({ shekels }: { shekels: number }) {
  const { dollarRate } = useCatalog();
  if (useLocale() !== "en" || !dollarRate) return null;
  return <span className="whitespace-nowrap font-sans text-sm font-normal text-muted">≈ ${toDollars(shekels, dollarRate).toLocaleString("en-US")}</span>;
}
