import { formatValue, type Unit } from "../format";

export type BarRow = { key: string; label: string; value: number; detail?: string };

/** Horizontal bars on one baseline; every value is written, so nothing needs hovering. */
export default function BarList({ rows, unit }: { rows: BarRow[]; unit: Unit }) {
  const max = Math.max(1, ...rows.map((r) => r.value));

  return (
    <ul className="space-y-4">
      {rows.map(({ key, label, value, detail }) => (
        <li key={key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0">{label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{formatValue(value, unit)}</span>
          </div>
          <div className="mt-1.5 h-3" aria-hidden="true">
            <div className="h-full rounded-r bg-copper" style={{ width: `${(value / max) * 100}%` }} />
          </div>
          {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
        </li>
      ))}
    </ul>
  );
}
