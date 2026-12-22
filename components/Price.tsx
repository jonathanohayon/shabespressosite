import { useLocale } from "next-intl";
import type { Currency } from "@/config/currencies";
import { pickLocale } from "@/config/locales";
import { formatPrice } from "@/lib/format-price";

// Playfair has no shekel glyph, and Inter keeps it in a separate 85 KB file:
// the sign alone uses the system font so that file is never downloaded.
export default function Price({ amount, currency = "ILS", className = "" }: { amount: number; currency?: Currency; className?: string }) {
  const text = formatPrice(amount, currency, pickLocale(useLocale()));
  return (
    <span className={`whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      {currency === "ILS" ? <><span className="font-[system-ui]">₪</span>{text.slice(1)}</> : text}
    </span>
  );
}
