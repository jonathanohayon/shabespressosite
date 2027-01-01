import Link from "next/link";
import DatePicker from "./DatePicker";

const PRESETS = [
  { value: "1", label: "Aujourd’hui" },
  { value: "7", label: "7 jours" },
  { value: "30", label: "30 jours" },
  { value: "90", label: "90 jours" },
];

type Props = {
  selected: string;
  from: string;
  to: string;
  today: string;
  /** The first day that has figures. */
  min?: string;
  path?: string;
  presets?: { value: string; label: string }[];
  /** Other choices of the page, kept in the address. */
  keep?: Record<string, string>;
};

/** Shortcuts, and a calendar. The range lives in the address. */
export default function RangePicker({ selected, from, to, today, min, path = "/admin", presets = PRESETS, keep = {} }: Props) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <nav aria-label="Période" className="grid w-full grid-cols-4 rounded-lg border border-line bg-surface p-1 sm:flex sm:w-auto">
        {presets.map(({ value, label }) => (
          <Link
            key={value}
            href={`${path}?${new URLSearchParams({ ...keep, jours: value })}`}
            scroll={false}
            aria-current={selected === value ? "true" : undefined}
            className="flex min-h-9 items-center justify-center rounded-md px-1 text-sm whitespace-nowrap text-muted hover:text-ink aria-[current]:bg-ink aria-[current]:font-semibold aria-[current]:text-paper sm:px-4"
          >
            {label}
          </Link>
        ))}
      </nav>
      <DatePicker key={`${from} ${to}`} from={from} to={to} min={min} max={today} chosen={selected === "custom"} path={path} keep={keep} />
    </div>
  );
}
