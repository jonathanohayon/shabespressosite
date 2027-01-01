import { formatPercent } from "./format";

type Props = {
  label: string;
  value: string;
  /** Change against the previous period as a ratio; null when there is nothing to compare with. */
  change: number | null;
  /** "points" for a figure that is itself a percentage. */
  changeUnit?: "percent" | "points";
  /** Which way is good news. "none" for a figure that is neither, such as a budget. */
  good?: "up" | "down" | "none";
};

export default function StatTile({ label, value, change, changeUnit = "percent", good = "up" }: Props) {
  const flat = change !== null && Math.abs(change) < 0.0005;
  const up = change !== null && change > 0;
  const tone = good === "none" ? "text-ink" : up === (good === "up") ? "text-[#006c10]" : "text-danger";
  const size =
    change === null ? "" : changeUnit === "points" ? formatPercent(Math.abs(change)).replace("%", "pts") : formatPercent(Math.abs(change));

  return (
    <div className="panel p-4 sm:p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{value}</p>
      <p className="mt-2 text-sm text-muted">
        {change === null ? (
          "Pas de comparaison"
        ) : flat ? (
          "Stable"
        ) : (
          <>
            <span className={`font-semibold ${tone}`}>
              <span aria-hidden="true">{up ? "↑" : "↓"} </span>
              <span className="sr-only">{up ? "Hausse de " : "Baisse de "}</span>
              {size}
            </span>{" "}
            <span className="whitespace-nowrap">vs période préc.</span>
          </>
        )}
      </p>
    </div>
  );
}
