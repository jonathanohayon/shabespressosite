import type { Row } from "@/lib/marketing/report";
import { formatCount, formatPercent } from "../format";

const W = 240;
const H = 84;
const LABELS = ["Début", "25 %", "50 %", "75 %", "Fin"];

/** One small curve per video, all on the same scale: the share still watching at each quarter. */
export default function Retention({ videos }: { videos: Row[] }) {
  return (
    <ul className="grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
      {videos.map(({ id, name, campaign, figures: f }) => {
        const kept = [1, f.p25 / f.plays, f.p50 / f.plays, f.p75 / f.plays, f.p100 / f.plays].map((v) => Math.min(1, v));
        const points = kept.map((v, i) => `${(i / 4) * W},${4 + (1 - v) * (H - 8)}`);
        return (
          <li key={id} className="min-w-0">
            <p className="truncate text-sm font-semibold" title={name}>{name}</p>
            <p className="truncate text-sm text-muted" title={campaign}>{campaign}</p>
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block w-full overflow-visible" role="img"
              aria-label={`Encore là : ${kept.map((v, i) => `${LABELS[i]} ${formatPercent(v)}`).join(", ")}`}>
              <line x1="0" x2={W} y1={H - 4} y2={H - 4} stroke="#b9a898" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <path d={`M0,${H - 4}L${points.join("L")}L${W},${H - 4}Z`} fill="var(--copper)" fillOpacity={0.1} />
              <path d={`M${points.join("L")}`} fill="none" stroke="var(--copper)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              {points.slice(1).map((p, i) => {
                const [cx, cy] = p.split(",");
                return <circle key={p} cx={cx} cy={cy} r="4" fill="var(--copper)" stroke="var(--surface)" strokeWidth="2"><title>{`${LABELS[i + 1]} : ${formatPercent(kept[i + 1])}`}</title></circle>;
              })}
            </svg>
            <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-muted">{LABELS.map((l) => <span key={l}>{l}</span>)}</div>
            <p className="mt-2 text-sm">
              <strong className="font-semibold">{formatPercent(kept[4])}</strong> jusqu’au bout · {formatCount(f.watched / f.plays)} s en moyenne
            </p>
            <p className="text-sm text-muted">{formatCount(f.plays)} lectures</p>
          </li>
        );
      })}
    </ul>
  );
}
