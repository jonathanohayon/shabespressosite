// Playfair has no shekel glyph, so prices are always set in the text font.
export default function Price({ amount, className = "" }: { amount: number; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      ₪{amount.toLocaleString("en-US")}
    </span>
  );
}
