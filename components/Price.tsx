import { useLocale } from "next-intl";
import type { Currency } from "@/config/currencies";
import { pickLocale } from "@/config/locales";
import { formatPrice } from "@/lib/format-price";

// Playfair has no shekel glyph, and Inter keeps it in a separate 85 KB file:
// the sign alone uses the system font so that file is never downloaded.
type Props = {
  amount: number;
  currency?: Currency;
  /** Converted from the shekels that are charged: "≈" before it. */
  about?: boolean;
  /** Taken off: "−" before it. */
  minus?: boolean;
  className?: string;
};

export default function Price({ amount, currency = "ILS", about = false, minus = false, className = "" }: Props) {
  const text = formatPrice(amount, currency, pickLocale(useLocale()));
  return (
    <span className={`shop-price whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      {about && "≈\u00a0"}
      {minus && "−"}
      {currency === "ILS" ? <><span className="font-[system-ui]">₪</span>{text.slice(1)}</> : text}
    </span>
  );
}
