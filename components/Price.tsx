// Playfair has no shekel glyph, and Inter keeps it in a separate 85 KB file:
// the sign alone uses the system font so that file is never downloaded.
export default function Price({ amount, className = "" }: { amount: number; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-sans font-semibold tabular-nums ${className}`} dir="ltr">
      <span className="font-[system-ui]">₪</span>
      {amount.toLocaleString("en-US")}
    </span>
  );
}
