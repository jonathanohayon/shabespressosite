"use client";

import { useLocale, useTranslations } from "next-intl";
import { pickLocale } from "@/config/locales";
import { hasDetails, type PublicPickupPoint } from "@/lib/pickup";

/** Keeps "9:00–18:00" in reading order inside Hebrew text. */
const isolateRanges = (text: string) =>
  text.replace(/\d[\d:.]*\s?[–-]\s?[\d:.]*\d/g, (range) => `\u2066${range}\u2069`);

/** Only the lines the shop has filled in; nothing at all when there are none. */
export default function PickupDetails({ point, className = "" }: { point?: PublicPickupPoint; className?: string }) {
  const locale = pickLocale(useLocale());
  const t = useTranslations("PickupPoint");
  if (!point || !hasDetails(point)) return null;

  const lines = [
    { label: t("address"), value: point.address[locale] },
    { label: t("hours"), value: isolateRanges(point.hours[locale]) },
    { label: t("contact"), value: point.contact },
    {
      label: t("phone"),
      value: point.phone && (
        <a
          href={`tel:${point.phone.replace(/[^\d+]/g, "")}`}
          className="inline-flex min-h-11 items-center text-copper underline underline-offset-4"
        >
          <bdi dir="ltr">{point.phone}</bdi>
        </a>
      ),
    },
    { label: t("instructions"), value: point.instructions[locale] },
  ].filter(({ value }) => value);

  return (
    <dl className={`space-y-3 text-start leading-relaxed ${className}`}>
      {lines.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="break-words whitespace-pre-line text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
