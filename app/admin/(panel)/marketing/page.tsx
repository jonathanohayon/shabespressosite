import type { Metadata } from "next";
import BarList from "@/components/admin/charts/BarList";
import ChartCard from "@/components/admin/charts/ChartCard";
import TimeChart from "@/components/admin/charts/TimeChart";
import { formatCount, formatDay, formatDayShort, formatInstant, formatMoney, formatPercent, formatRange } from "@/components/admin/format";
import { marketingAdvice } from "@/components/admin/marketing/advice";
import AdviceList from "@/components/admin/marketing/AdviceList";
import FiguresTable, { MARKET_NAMES } from "@/components/admin/marketing/FiguresTable";
import Filters from "@/components/admin/marketing/Filters";
import Funnel, { STEPS } from "@/components/admin/marketing/Funnel";
import LoadFigures from "@/components/admin/marketing/LoadFigures";
import MarketBars, { type MarketRow } from "@/components/admin/marketing/MarketBars";
import Retention from "@/components/admin/marketing/Retention";
import RangePicker from "@/components/admin/RangePicker";
import StatTile from "@/components/admin/StatTile";
import { getAdminService, requireAdmin } from "@/lib/admin";
import type { Days } from "@/lib/admin/range";
import { chosenDays, costPerSale, knownDays, lastDays, marketingReport, ratio, type MarketFilter, type MarketingReport } from "@/lib/marketing/report";
import type { MarketingData, SourceState } from "@/lib/marketing/types";

export const metadata: Metadata = { title: "Analyse marketing" };

const PRESETS = [
  { value: "7", label: "7 jours" },
  { value: "30", label: "30 jours" },
  { value: "90", label: "90 jours" },
  { value: "tout", label: "Tout" },
];
/** Fewer plays say nothing of a video. */
const MIN_PLAYS = 100;
const VIDEOS_SHOWN = 6;
const CAMPAIGNS_SHOWN = 8;
/** One sale makes a cost per sale that means nothing. */
const MIN_SALES = 3;

type Query = Record<string, string | string[] | undefined>;
const one = (value: Query[string]) => (typeof value === "string" ? value : "");

function parseDays({ jours, du, au }: Query, known: Days): { selected: string; days: Days; refused: boolean } {
  const from = one(du);
  const to = one(au);
  const custom = from && to ? chosenDays(from, to) : null;
  if (custom) return { selected: "custom", days: custom, refused: false };
  const selected = PRESETS.some(({ value }) => value === jours) ? one(jours) : "30";
  return { selected, days: selected === "tout" ? known : lastDays(known, Number(selected)), refused: Boolean(from && to) };
}

/** The latest first. Meta names several of them alike: the day each one started tells them apart. */
function campaignChoices({ ads, adDays }: MarketingData) {
  const names = new Map(ads.map((ad) => [ad.id, ad]));
  const starts = new Map<string, { name: string; first: string }>();
  for (const { adId, day } of adDays) {
    const ad = names.get(adId);
    const known = ad && starts.get(ad.campaignId);
    if (ad && (!known || day < known.first)) starts.set(ad.campaignId, { name: ad.campaign, first: day });
  }
  return [...starts]
    .sort(([, a], [, b]) => b.first.localeCompare(a.first))
    .map(([id, { name, first }]) => ({ id, name: `${name} (${formatDay(first)})` }));
}

/** In one sentence when both sources stop on the same day. */
function knownUntil({ ads, site }: MarketingData["sources"]): string {
  if (ads && site && ads.to !== site.to) return `Pubs connues jusqu’au ${formatDay(ads.to)}, visites jusqu’au ${formatDay(site.to)}`;
  const last = (ads ?? site)?.to;
  return last ? `Chiffres connus jusqu’au ${formatDay(last)}` : "";
}

/** The year once, unless it changes on the way. */
function period(from: string, to: string): string {
  const withYear = (day: string) => `${formatDayShort(day)} ${day.slice(0, 4)}`;
  if (from === to) return withYear(from);
  return `${from.slice(0, 4) === to.slice(0, 4) ? formatDayShort(from) : withYear(from)} – ${withYear(to)}`;
}

const change = (now: number | null, before: number | null | undefined) => (now === null || !before ? null : now / before - 1);

export default async function MarketingPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const data = await (await getAdminService()).getMarketing();
  const known = knownDays(data);
  if (!known) return <NothingYet />;

  const query = await searchParams;
  const { selected, days, refused } = parseDays(query, known);
  const market: MarketFilter = query.pays === "IL" || query.pays === "US" ? query.pays : "all";
  const campaigns = campaignChoices(data);
  const campaignId = campaigns.find(({ id }) => id === query.campagne)?.id ?? null;
  const withMessaging = query.whatsapp === "1";
  const report = marketingReport(data, { days, market, campaignId, withMessaging });
  const keep = {
    ...(market === "all" ? {} : { pays: market }),
    ...(campaignId ? { campagne: campaignId } : {}),
    ...(withMessaging ? { whatsapp: "1" } : {}),
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analyse marketing</h1>
          <p className="mt-1 text-muted">{formatRange(days.from, days.to)}</p>
          <p className="text-sm text-muted">{knownUntil(data.sources)}</p>
        </div>
        <RangePicker path="/admin/marketing" presets={PRESETS} keep={keep} selected={selected} from={days.from} to={days.to} today={known.to} />
      </div>
      {refused && (
        <p role="alert" className="mt-4 text-danger">
          Ces dates ne conviennent pas : la fin doit suivre le début, sur un an au plus. Voici les 30 derniers jours connus.
        </p>
      )}
      <Filters
        market={market === "all" ? "" : market}
        campaign={campaignId ?? ""}
        campaigns={campaigns}
        withMessaging={withMessaging}
        hasMessaging={data.ads.some((ad) => ad.messaging)}
      />
      <Headline report={report} />
      <AdviceList advice={marketingAdvice(report)} />
      <Charts report={report} oneCampaign={campaignId !== null} />
      <Sources sources={data.sources} />
    </>
  );
}

function NothingYet() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Analyse marketing</h1>
      <section className="panel mt-6 px-6 py-14 text-center">
        <h2 className="text-xl font-semibold text-balance">Aucun chiffre pour le moment</h2>
        <p className="mx-auto mt-2 mb-6 max-w-md text-muted">
          Chargez un fichier de chiffres, ou reliez Meta et Wix au site : les chiffres se mettront alors à jour toutes les heures.
        </p>
        <LoadFigures />
      </section>
    </>
  );
}

function Headline({ report: { current, previous } }: { report: MarketingReport }) {
  const { ads, site } = current;
  const conversion = ratio(site.orders, site.visits);
  const before = previous.site && ratio(previous.site.orders, previous.site.visits);
  const cost = costPerSale(ads);
  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Dépenses en publicité" value={formatMoney(ads.spend)} change={change(ads.spend, previous.ads?.spend)} good="none" />
        <StatTile label="Ventes dues aux pubs" value={formatCount(ads.sales)} change={change(ads.sales, previous.ads?.sales)} />
        <StatTile label="Coût par vente" value={cost === null ? "–" : formatMoney(cost)} change={change(cost, previous.ads && costPerSale(previous.ads))} good="down" />
        <StatTile label="Montant de ces ventes" value={formatMoney(ads.revenue)} change={change(ads.revenue, previous.ads?.revenue)} />
        <StatTile label="Clics sur les pubs" value={formatCount(ads.clicks)} change={change(ads.clicks, previous.ads?.clicks)} />
        <StatTile label="Visites du site" value={formatCount(site.visits)} change={change(site.visits, previous.site?.visits)} />
        <StatTile label="Commandes du site" value={formatCount(site.orders)} change={change(site.orders, previous.site?.orders)} />
        <StatTile
          label="Visites qui commandent"
          value={conversion === null ? "–" : formatPercent(conversion)}
          change={conversion === null || before === null ? null : conversion - before}
          changeUnit="points"
        />
      </div>
      <p className="mt-3 text-sm text-muted">
        Ventes dues aux pubs : celles que Meta relie à une pub ; il peut en manquer. Commandes du site : toutes celles de Wix, avec ou sans pub.
      </p>
    </>
  );
}

function marketRows({ IL, US }: MarketingReport["markets"]): MarketRow[] {
  const share = (label: string, part: "products" | "carts" | "orders", whole: "visits" | "products" | "carts"): MarketRow => {
    const side = ({ site }: typeof IL) => {
      const size = ratio(site[part], site[whole]);
      return { size, text: size === null ? "–" : `${formatPercent(size)} (${formatCount(site[part])} / ${formatCount(site[whole])})` };
    };
    return { label, values: { IL: side(IL), US: side(US) } };
  };
  const money = (label: string, of: (side: typeof IL) => number | null, note?: string): MarketRow => {
    const side = (s: typeof IL) => ({ size: of(s), text: of(s) === null ? "–" : formatMoney(of(s)!) });
    return { label, note, values: { IL: side(IL), US: side(US) } };
  };
  return [
    share("Visites qui voient un produit", "products", "visits"),
    share("Pages produit qui mènent au panier", "carts", "products"),
    share("Paniers qui deviennent une commande", "orders", "carts"),
    money("Dépenses en publicité", ({ ads }) => ads.spend),
    money("Coût par vente", ({ ads }) => costPerSale(ads), "le plus court est le meilleur"),
  ];
}

function Charts({ report, oneCampaign }: { report: MarketingReport; oneCampaign: boolean }) {
  const { current, timeline, markets, ads, campaigns, siteDays } = report;
  const per = timeline.unit === "day" ? "par jour" : "par semaine";
  const dates = timeline.points.map((p) => formatDayShort(p.date));
  const videos = ads.filter((ad) => ad.figures.plays >= MIN_PLAYS).slice(0, VIDEOS_SHOWN);
  const proven = campaigns.filter((c) => c.figures.sales >= MIN_SALES).sort((a, b) => costPerSale(a.figures)! - costPerSale(b.figures)!);
  const rows = marketRows(markets);

  return (
    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      {current.ads.spend > 0 && timeline.points.length > 1 && (
        <>
          <ChartCard title={`Dépenses ${per}`} table={{ head: ["Date", "Dépenses"], rows: timeline.points.map((p, i) => [dates[i], formatMoney(p.spend)]) }}>
            <TimeChart kind="bars" unit="money" ariaLabel={`Dépenses ${per}`} points={timeline.points.map((p, i) => ({ key: p.date, label: dates[i], value: p.spend }))} />
          </ChartCard>
          <ChartCard title={`Ventes dues aux pubs ${per}`} table={{ head: ["Date", "Ventes"], rows: timeline.points.map((p, i) => [dates[i], formatCount(p.sales)]) }}>
            <TimeChart kind="bars" unit="count" ariaLabel={`Ventes dues aux pubs ${per}`} points={timeline.points.map((p, i) => ({ key: p.date, label: dates[i], value: p.sales }))} />
          </ChartCard>
        </>
      )}

      <ChartCard
        title="Où les visiteurs s’arrêtent"
        note={siteDays ? `${formatRange(siteDays.from, siteDays.to)}${oneCampaign ? ", visites venues de cette campagne" : ""}` : undefined}
        table={{ head: ["Étape", "Visites"], rows: STEPS.map(({ key, label }) => [label, formatCount(current.site[key])]) }}
      >
        {current.site.visits > 0 ? <Funnel figures={current.site} /> : <p className="text-muted">Aucune visite connue pour cette sélection.</p>}
      </ChartCard>

      <ChartCard
        title="Israël et États-Unis, côte à côte"
        note="Même période, mêmes règles"
        table={{ head: ["Chiffre", "Israël", "États-Unis"], rows: rows.map((r) => [r.label, r.values.IL.text, r.values.US.text]) }}
      >
        <MarketBars rows={rows} />
      </ChartCard>

      {videos.length > 0 && (
        <section aria-labelledby="videos" className="panel min-w-0 p-4 sm:p-5 lg:col-span-2">
          <h2 id="videos" className="font-semibold">Jusqu’où les vidéos sont regardées</h2>
          <p className="mt-0.5 mb-5 text-sm text-muted">Part des lectures encore en cours à chaque quart de la vidéo</p>
          <Retention videos={videos} />
        </section>
      )}

      {ads.length > 0 && (
        <section aria-labelledby="pubs" className="panel min-w-0 p-4 sm:p-5 lg:col-span-2">
          <h2 id="pubs" className="font-semibold">Chaque pub, sur la période</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted">De la plus coûteuse à la moins coûteuse</p>
          <FiguresTable rows={ads} label="Chaque pub, tableau" detail={(row) => `${row.campaign} · ${MARKET_NAMES[row.market]}`} />
        </section>
      )}

      {proven.length > 1 && (
        <ChartCard
          title="Coût par vente de chaque campagne"
          note={`Campagnes d’au moins ${MIN_SALES} ventes, depuis leur début, sans tenir compte des dates choisies`}
          className="lg:col-span-2"
          table={{ head: ["Campagne", "Coût par vente", "Ventes"], rows: proven.map((c) => [`${c.name} (${period(c.first, c.last)})`, formatMoney(costPerSale(c.figures)!), formatCount(c.figures.sales)]) }}
        >
          <BarList
            unit="money"
            rows={proven.slice(0, CAMPAIGNS_SHOWN).map((c) => ({
              key: c.id,
              label: c.name,
              value: costPerSale(c.figures)!,
              detail: `${formatCount(c.figures.sales)} vente${c.figures.sales > 1 ? "s" : ""} pour ${formatMoney(c.figures.spend)} · ${MARKET_NAMES[c.market]} · ${period(c.first, c.last)}`,
            }))}
          />
        </ChartCard>
      )}

      {campaigns.length > 0 && (
        <section aria-labelledby="campagnes" className="panel min-w-0 p-4 sm:p-5 lg:col-span-2">
          <h2 id="campagnes" className="font-semibold">Toutes les campagnes, depuis leur début</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted">Sans tenir compte des dates choisies. Les personnes touchées ne sont connues que pour une campagne d’une seule pub.</p>
          <FiguresTable rows={campaigns} withReach label="Toutes les campagnes, tableau" detail={(row) => `${MARKET_NAMES[row.market]} · ${period(row.first, row.last)}`} />
        </section>
      )}
    </div>
  );
}

function SourceLine({ name, state }: { name: string; state: SourceState | null }) {
  if (!state) return <li>{name} : aucun chiffre.</li>;
  return (
    <li>
      {name} : du {formatDay(state.from)} au {formatDay(state.to)}, lus le {formatInstant(state.readAt)}
      {state.via === "file" ? " et chargés à la main." : ", relus toutes les heures."}
      {state.failedAt && <strong className="font-semibold text-danger"> La dernière lecture, le {formatInstant(state.failedAt)}, a échoué.</strong>}
    </li>
  );
}

function Sources({ sources }: { sources: MarketingData["sources"] }) {
  return (
    <section aria-labelledby="sources" className="mt-8 border-t border-line pt-5 text-sm">
      <h2 id="sources" className="font-semibold">D’où viennent ces chiffres</h2>
      <ul className="mt-2 mb-4 space-y-1 text-muted">
        <SourceLine name="Pubs Meta" state={sources.ads} />
        <SourceLine name="Visites et commandes de la boutique Wix" state={sources.site} />
      </ul>
      <LoadFigures />
    </section>
  );
}
