"use client";

import { useLocale, useTranslations } from "next-intl";
import { pickLocale } from "@/config/locales";
import { useCatalog } from "@/context/CatalogContext";
import { Link } from "@/lib/navigation";
import { hasDetails } from "@/lib/pickup";
import PickupDetails from "./PickupDetails";

export function PickupList() {
  const locale = pickLocale(useLocale());
  const { pickupPoints } = useCatalog();
  return pickupPoints.map((point) => (
    <section key={point.id} className="border-t border-line py-7">
      <h2 className="font-display text-2xl text-ink">{point.name[locale]}</h2>
      <PickupDetails point={point} className="mt-4" />
    </section>
  ));
}

/** Leads to the page only once it says more than the names of the cities. */
export function PickupLink({ className }: { className: string }) {
  const t = useTranslations("PickupPoint");
  const { pickupPoints } = useCatalog();
  if (!pickupPoints.some(hasDetails)) return null;
  return (
    <Link href="/pickup-points" className={className}>
      {t("title")}
    </Link>
  );
}
