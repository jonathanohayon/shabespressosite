import { currencySymbol, type Currency } from "@/config/currencies";

// Playfair has no shekel glyph, and Inter keeps it in a separate 85 KB file:
// the sign alone uses the system font so that file is never downloaded.
export default function Price({ amount, currency = "ILS", className = "" }: { amount: number; currency?: Currency; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      {currency === "ILS" ? <span className="font-[system-ui]">₪</span> : currencySymbol(currency)}
      {amount.toLocaleString("en-US")}
    </span>
  );
}
