type Option<K extends string> = {
  key: K;
  title: string;
  detail?: React.ReactNode;
  /** A drawing makes the option a large one. */
  icon?: React.ReactNode;
  disabled?: boolean;
};

/** Options side by side: one tap, everything in view. Radio buttons for the keyboard and screen readers. */
export default function TileChoice<K extends string>({
  name,
  label,
  options,
  value,
  onSelect,
  invalid = false,
  className = "grid-cols-2",
}: {
  name: string;
  /** Read aloud; the options speak for themselves on screen. */
  label: string;
  options: Option<K>[];
  value: K | null;
  onSelect: (key: K) => void;
  invalid?: boolean;
  /** The columns. */
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-3 ${className}`}>
      {options.map(({ key, title, detail, icon, disabled }) => {
        const checked = key === value;
        return (
          <label
            key={key}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-copper ${
              icon ? "min-h-32 px-2 py-4" : "min-h-16 px-2 py-2.5"
            } ${disabled ? "cursor-not-allowed border-line bg-sand/40" : "cursor-pointer"} ${
              checked ? "border-copper bg-paper" : disabled ? "" : invalid ? "border-danger" : "border-line hover:border-muted"
            }`}
          >
            <input type="radio" name={name} checked={checked} disabled={disabled} onChange={() => onSelect(key)} className="sr-only" />
            {icon && <span className={`mb-1.5 ${checked ? "text-copper" : "text-muted"} ${disabled ? "opacity-50 grayscale" : ""}`}>{icon}</span>}
            <span className={`font-semibold text-balance ${disabled ? "text-muted" : ""}`}>{title}</span>
            {detail && <span className="text-sm text-balance text-muted">{detail}</span>}
            {checked && (
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" className="absolute -end-2 -top-2 text-copper">
                <circle cx="12" cy="12" r="11" fill="currentColor" />
                <path d="m7 12.5 3.3 3.3L17 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </label>
        );
      })}
    </div>
  );
}

const line = { width: 34, height: 34, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const ShopIcon = () => (
  <svg aria-hidden="true" {...line}>
    <path d="M4 10v10h16V10M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM9.5 20v-5.5h5V20" />
  </svg>
);

export const TruckIcon = () => (
  <svg aria-hidden="true" {...line} className="flip-rtl">
    <path d="M9 17.5h5.5V6H2.5v11.5H5M14.5 9.5h4l3 4v4H19" />
    <circle cx="7" cy="17.8" r="2" />
    <circle cx="17" cy="17.8" r="2" />
  </svg>
);
