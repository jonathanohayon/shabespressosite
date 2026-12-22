const TONES = {
  good: { mark: "✓", className: "text-[#006c10]" },
  bad: { mark: "!", className: "text-danger" },
  quiet: { mark: "", className: "text-muted" },
};

/** Status in words, with a mark, so that colour never says it alone. */
export default function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  const { mark, className } = TONES[tone];
  return (
    <span className={`whitespace-nowrap ${className} ${tone === "bad" ? "font-semibold" : ""}`}>
      {mark && <span aria-hidden="true">{mark} </span>}
      {children}
    </span>
  );
}
