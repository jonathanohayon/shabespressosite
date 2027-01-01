import Link from "next/link";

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
  path?: string;
  presets?: { value: string; label: string }[];
  /** Other choices of the page, kept in the address. */
  keep?: Record<string, string>;
};

/** Plain links and a GET form: the range lives in the address and works without scripts. */
export default function RangePicker({ selected, from, to, today, path = "/admin", presets = PRESETS, keep = {} }: Props) {
  const custom = selected === "custom";

  return (
    <div className="flex flex-wrap items-center gap-2">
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
      <details className="group relative w-full sm:w-auto" open={custom || undefined}>
        <summary className="btn btn-quiet w-full list-none text-sm font-normal sm:w-auto [&::-webkit-details-marker]:hidden">
          Dates au choix
        </summary>
        <form action={path} className="panel mt-2 grid gap-3 p-4 sm:absolute sm:right-0 sm:z-10 sm:w-72">
          {Object.entries(keep).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <label className="text-sm">
            Du
            <input type="date" name="du" required max={today} defaultValue={from} className="field mt-1" />
          </label>
          <label className="text-sm">
            Au
            <input type="date" name="au" required max={today} defaultValue={to} className="field mt-1" />
          </label>
          <button className="btn btn-main">Afficher</button>
        </form>
      </details>
    </div>
  );
}
