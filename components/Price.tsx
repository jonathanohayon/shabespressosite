export type Currency = "ILS" | "USD";

// Playfair has no shekel glyph, and Inter keeps it in a separate 85 KB file:
// the sign alone uses the system font so that file is never downloaded.
export default function Price({ amount, currency = "ILS", className = "" }: { amount: number; currency?: Currency; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      {currency === "USD" ? "$" : <span className="font-[system-ui]">₪</span>}
      {amount.toLocaleString("en-US")}
    </span>
  );
}
