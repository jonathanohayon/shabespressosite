"use client";

import { useLocale } from "next-intl";
import type { Locale } from "@/config/locales";
import { useCatalog } from "@/context/CatalogContext";

/** The shop's announcement, above the header; nothing while it is switched off. */
export default function Banner() {
  const { banner } = useCatalog();
  const locale = useLocale() as Locale;
  const text = banner?.[locale];
  if (!text) return null;
  return (
    <p className="bg-ink px-5 py-2.5 text-center text-sm leading-snug font-medium text-balance text-paper">{text}</p>
  );
}
