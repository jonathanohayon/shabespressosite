import type { Metadata } from "next";
import Link from "next/link";
import BarList, { type BarRow } from "@/components/admin/charts/BarList";
import ChartCard from "@/components/admin/charts/ChartCard";
import TimeChart from "@/components/admin/charts/TimeChart";
import { formatCount, formatDayShort, formatMoney, formatPercent, formatRange } from "@/components/admin/format";
import { countryName, LOCALE_NAMES, METHOD_NAMES } from "@/components/admin/labels";
import RangePicker from "@/components/admin/RangePicker";
import StatTile from "@/components/admin/StatTile";
import { getAdminService, requireAdmin } from "@/lib/admin";
import type { Breakdown, Stats, StatsRange } from "@/lib/admin/types";
import { shopDate } from "@/lib/catalog/dates";

export const metadata: Metadata = { title: "Tableau de bord" };

const PRESETS: Record<string, StatsRange> = {
  "1": { preset: "today" },
  "7": { preset: "7d" },
  "30": { preset: "30d" },
  "90": { preset: "90d" },
};

type Query = { jours?: string | string[]; du?: string | string[]; au?: string | string[] };

function parseRange({ jours, du, au }: Query): { selected: string; range: StatsRange } {
  if (typeof du === "string" && typeof au === "string") {
    return { selected: "custom", range: { preset: "custom", from: du, to: au } };
  }
  const selected = typeof jours === "string" && jours in PRESETS ? jours : "30";
  return { selected, range: PRESETS[selected] };
}

const ratioChange = (now: number | null, before: number | null) => (now === null || !before ? null : now / before - 1);

/** The six largest rows; the rest folds into one. */
function rowsOf(list: Breakdown[], name: (key: string) => string): BarRow[] {
  const sorted = [...list].sort((a, b) => b.orders - a.orders);
  const rest = sorted.slice(6).reduce((sum, r) => sum + r.orders, 0);
  const rows = sorted.slice(0, 6).map((r) => ({ key: r.key, label: name(r.key), value: r.orders }));
  return rest ? [...rows, { key: "autres", label: "Autres", value: rest }] : rows;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const service = await getAdminService();
  const { selected, range } = parseRange(await searchParams);
  const asked = await service.getStats(range);
  const report = asked ?? (await service.getStats(PRESETS["30"]));
  if (!report) throw new Error("No statistics for the default range");
  const { current, previous } = report;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tableau de bord</h1>
          <p className="mt-1 text-muted">{formatRange(current.from, current.to)}</p>
        </div>
        <RangePicker selected={asked ? selected : "30"} from={current.from} to={current.to} today={shopDate(new Date())} />
      </div>
      {!asked && (
        <p role="alert" className="mt-4 text-danger">
          Ces dates ne conviennent pas : la fin doit suivre le début, sur un an au plus. Voici les 30 derniers jours.
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Revenus confirmés sur ce site" value={formatMoney(current.revenue)} change={ratioChange(current.revenue, previous.revenue)} />
        <StatTile label="Commandes payées" value={formatCount(current.paidOrders)} change={ratioChange(current.paidOrders, previous.paidOrders)} />
        <StatTile
          label="Panier moyen"
          value={current.averageBasket === null ? "–" : formatMoney(current.averageBasket)}
          change={ratioChange(current.averageBasket, previous.averageBasket)}
        />
        <StatTile
          label="Paniers payés / paniers arrivés au paiement"
          value={current.funnel.conversion === null ? "–" : formatPercent(current.funnel.conversion)}
          change={
            current.funnel.conversion === null || previous.funnel.conversion === null
              ? null
              : current.funnel.conversion - previous.funnel.conversion
          }
          changeUnit="points"
        />
      </div>
      <p className="mt-3 text-sm text-muted">
        Livraison comprise. Ces chiffres ne comptent ni les ventes faites sur Wix, ni les paiements dont l’acheteur a fermé la page avant la confirmation.
      </p>

      {current.paidOrders === 0 && (
        <section className="panel mt-4 px-6 py-14 text-center">
          <h2 className="text-xl font-semibold text-balance">Aucune commande payée sur cette période</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">
            {formatRange(current.from, current.to)}. Les graphiques apparaîtront ici dès le premier paiement.
          </p>
          <Link href="/admin/produits" className="btn btn-quiet mt-6">Vérifier les prix affichés</Link>
        </section>
      )}
      <Charts stats={current} />
    </>
  );
}

function Charts({ stats }: { stats: Stats }) {
  const { funnel, perDay } = stats;
  const share = (n: number) => `${formatPercent(n / funnel.attempts)} des paniers`;
  const steps = [
    { key: "attempts", label: "Arrivés au paiement", value: funnel.attempts },
    { key: "paid", label: "Payés", value: funnel.paid, detail: share(funnel.paid) },
    { key: "failed", label: "Refusés", value: funnel.failed, detail: share(funnel.failed) },
    { key: "notConfirmed", label: "Non confirmés", value: funnel.notConfirmed, detail: share(funnel.notConfirmed) },
  ];
  const breakdowns = [
    { title: "Livraison ou retrait", rows: rowsOf(stats.byMethod, (k) => METHOD_NAMES[k] ?? k) },
    { title: "Langue du client", rows: rowsOf(stats.byLocale, (k) => LOCALE_NAMES[k] ?? k) },
    { title: "Pays du client", rows: rowsOf(stats.byCountry, countryName) },
  ];
  const paid = stats.paidOrders > 0;

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {/* One day has no trend: the figures above already say it all. */}
      {paid && perDay.length > 1 && (
        <>
          <ChartCard
            title="Revenus confirmés par jour"
            className="lg:col-span-2"
            table={{ head: ["Jour", "Montant"], rows: perDay.map((d) => [formatDayShort(d.date), formatMoney(d.revenue)]) }}
          >
            <TimeChart
              kind="area"
              unit="money"
              ariaLabel="Revenus confirmés par jour"
              points={perDay.map((d) => ({ key: d.date, label: formatDayShort(d.date), value: d.revenue }))}
            />
          </ChartCard>
          <ChartCard
            title="Commandes par jour"
            table={{ head: ["Jour", "Commandes"], rows: perDay.map((d) => [formatDayShort(d.date), formatCount(d.orders)]) }}
          >
            <TimeChart
              kind="bars"
              unit="count"
              ariaLabel="Commandes par jour"
              points={perDay.map((d) => ({ key: d.date, label: formatDayShort(d.date), value: d.orders }))}
            />
          </ChartCard>
        </>
      )}
      {funnel.attempts > 0 && (
        <ChartCard
          title="Du paiement à la commande"
          note="Paniers arrivés au paiement pendant la période"
          table={{ head: ["Étape", "Paniers"], rows: steps.map((s) => [s.label, formatCount(s.value)]) }}
        >
          <BarList unit="count" rows={steps} />
        </ChartCard>
      )}
      {paid && (
        <>
          <ChartCard
            title="Revenus par machine"
            note="Hors livraison"
            table={{
              head: ["Machine", "Vendues", "Montant"],
              rows: stats.byProduct.map((p) => [p.name, formatCount(p.quantity), formatMoney(p.revenue)]),
            }}
          >
            <BarList
              unit="money"
              rows={stats.byProduct.map((p) => ({
                key: p.productId,
                label: p.name,
                value: p.revenue,
                detail: `${formatCount(p.quantity)} vendue${p.quantity > 1 ? "s" : ""}`,
              }))}
            />
          </ChartCard>
          {breakdowns.map(({ title, rows }) => (
            <ChartCard
              key={title}
              title={title}
              note="Commandes payées"
              table={{ head: [title, "Commandes"], rows: rows.map((r) => [r.label, formatCount(r.value)]) }}
            >
              <BarList unit="count" rows={rows} />
            </ChartCard>
          ))}
        </>
      )}
    </div>
  );
}
