import { costPerSale, ratio, type Row } from "@/lib/marketing/report";
import { formatCount, formatMoney, formatPercent } from "../format";

export const MARKET_NAMES = { IL: "Israël", US: "États-Unis", other: "Plusieurs pays" };

const orDash = (value: number | null, show: (n: number) => string) => (value === null ? "–" : show(value));

const COLUMNS: { head: string; cell: (row: Row) => string }[] = [
  { head: "Dépenses", cell: ({ figures }) => formatMoney(figures.spend) },
  { head: "Affichages", cell: ({ figures }) => formatCount(figures.impressions) },
  { head: "Clics", cell: ({ figures }) => formatCount(figures.clicks) },
  { head: "Clics / affichages", cell: ({ figures }) => orDash(ratio(figures.clicks, figures.impressions), formatPercent) },
  { head: "Ventes", cell: ({ figures }) => formatCount(figures.sales) },
  { head: "Montant", cell: ({ figures }) => formatMoney(figures.revenue) },
  { head: "Coût par vente", cell: ({ figures }) => orDash(costPerSale(figures), formatMoney) },
  { head: "J’aime", cell: ({ figures }) => formatCount(figures.reactions) },
  { head: "Partages", cell: ({ figures }) => formatCount(figures.shares) },
];
/** Since the start of the ad, so only beside figures that count from there too. */
const REACH = { head: "Personnes touchées", cell: ({ reach }: Row) => orDash(reach, formatCount) };

type Props = { rows: Row[]; label: string; detail: (row: Row) => string; withReach?: boolean };

/** Scrolls sideways on a phone, with the names in view. */
export default function FiguresTable({ rows, label, detail, withReach = false }: Props) {
  const columns = withReach ? [COLUMNS[0], REACH, ...COLUMNS.slice(1)] : COLUMNS;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-left text-muted">
            <th scope="col" className="sticky left-0 bg-surface py-2 pr-4 font-normal">Nom</th>
            {columns.map(({ head }) => <th key={head} scope="col" className="py-2 pl-4 text-right font-normal whitespace-nowrap">{head}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-line">
              <th scope="row" className="sticky left-0 max-w-40 min-w-36 bg-surface py-2.5 pr-4 text-left font-normal sm:max-w-72 sm:min-w-52">
                <span className="line-clamp-2" title={row.name}>{row.name}</span>
                <span className="block text-muted">{detail(row)}</span>
              </th>
              {columns.map(({ head, cell }) => <td key={head} className="py-2.5 pl-4 text-right whitespace-nowrap">{cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
