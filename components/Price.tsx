// Le symbole ₪ n'existe pas dans Playfair Display : on le rend en Inter
// pour éviter le glyphe de substitution, et on formate les milliers.
export default function Price({ amount }: { amount: number }) {
  return (
    <span className="whitespace-nowrap" dir="ltr">
      <span className="font-[family-name:var(--font-inter)] font-semibold text-[0.78em] mr-[0.08em]">₪</span>
      {amount.toLocaleString("en-US")}
    </span>
  );
}
