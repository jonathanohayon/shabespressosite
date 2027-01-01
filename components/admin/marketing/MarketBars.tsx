export type MarketRow = { label: string; note?: string; values: Record<"IL" | "US", { size: number | null; text: string }> };

const SIDES = [
  { key: "IL", label: "Israël", color: "var(--copper)" },
  { key: "US", label: "États-Unis", color: "var(--market-us)" },
] as const;

/** Two bars per row. Rows do not share a scale: each compares the two countries on one figure. */
export default function MarketBars({ rows }: { rows: MarketRow[] }) {
  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {SIDES.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-2 whitespace-nowrap">
            <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: color }} />
            {label}
          </li>
        ))}
      </ul>
      <ul className="space-y-5">
        {rows.map(({ label, note, values }) => {
          const top = Math.max(values.IL.size ?? 0, values.US.size ?? 0) || 1;
          return (
            <li key={label}>
              <p className="text-sm">{label}{note && <span className="text-muted"> · {note}</span>}</p>
              <div className="mt-1.5 space-y-0.5">
                {SIDES.map(({ key, label: side, color }) => (
                  <div key={key} className="grid grid-cols-[1fr_auto] items-center gap-3">
                    <div className="h-3.5" aria-hidden="true">
                      <div className="h-full rounded-r" style={{ width: `${((values[key].size ?? 0) / top) * 100}%`, minWidth: values[key].size ? 3 : 0, background: color }} />
                    </div>
                    <span className="min-w-32 whitespace-nowrap text-right text-sm font-semibold tabular-nums"><span className="sr-only">{side} : </span>{values[key].text}</span>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
