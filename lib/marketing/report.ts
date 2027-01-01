/** The marketing page's figures. Pure: the page, its advice and its tests all start here. */

import { previousDays, resolveRange, type Days } from "@/lib/admin/range";
import { addDays, type ShopDate } from "@/lib/catalog/dates";
import {
  AD_FIGURES, VISIT_FIGURES,
  type Ad, type AdContent, type AdFigures, type Campaign, type Market, type MarketingData, type VisitDay, type VisitFigures,
} from "./types";

export type MarketFilter = Market | "all";

export type MarketingFilters = {
  days: Days;
  market: MarketFilter;
  /** null = every campaign. */
  campaignId: string | null;
  /** Counts the visits that came from ads inviting to write on WhatsApp. */
  withMessaging: boolean;
};

/** An ad, or a campaign, with what it did. */
export type Row = {
  id: string;
  name: string;
  /** The campaign of an ad. */
  campaign: string;
  market: Market;
  /** Since its start. null for a campaign, whose ads may reach the same people, unless it has a single one. */
  reach: number | null;
  first: ShopDate;
  last: ShopDate;
  figures: AdFigures;
};

/** An ad of a campaign, with what it did since its start. */
export type CampaignAd = { id: string; name: string; content: AdContent | null; figures: AdFigures };
export type CampaignState = "running" | "planned" | "paused" | "ended";
export type CampaignCard = { row: Row; details: Campaign; state: CampaignState; ads: CampaignAd[] };

export type Side = { ads: AdFigures; site: VisitFigures };

export type MarketingReport = {
  days: Days;
  current: Side;
  /** As many days just before; null where that source does not cover them all. */
  previous: { ads: AdFigures | null; site: VisitFigures | null };
  /** Days, or weeks over a long period. */
  timeline: { unit: "day" | "week"; points: { date: ShopDate; spend: number; sales: number }[] };
  ads: Row[];
  /** Israel and the United States over the same days, whatever the market chosen. */
  markets: Record<"IL" | "US", Side>;
  /** Since their start, whatever the days chosen. The most expensive first. */
  campaigns: Row[];
  /** What each of them is, and its ads. The running ones first, then the latest. */
  cards: CampaignCard[];
  /** The days of the period that the site's figures cover; null = none. */
  siteDays: Days | null;
};

const LONG_PERIOD_DAYS = 92;

/** null without a denominator. */
export const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);
export const costPerSale = ({ spend, sales }: AdFigures) => ratio(spend, sales);

function add<K extends string>(keys: readonly K[], rows: Record<K, number>[]): Record<K, number> {
  const total = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
  for (const row of rows) for (const key of keys) total[key] += row[key];
  return total;
}
const addAds = (rows: AdFigures[]) => add(AD_FIGURES, rows);
const addVisits = (rows: VisitFigures[]) => add(VISIT_FIGURES, rows);

const within = ({ from, to }: Days) => ({ day }: { day: ShopDate }) => day >= from && day <= to;
const lengthOf = ({ from, to }: Days) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/** Every day known by either source; null while nothing is stored. */
export function knownDays({ sources: { ads, site } }: MarketingData): Days | null {
  const spans = [ads, site].filter((span) => span !== null);
  if (!spans.length) return null;
  return {
    from: spans.map((s) => s.from).sort()[0],
    to: spans.map((s) => s.to).sort().at(-1)!,
  };
}

/** The last days known, not the last days of the calendar: figures loaded by hand stop on a day. */
export function lastDays(known: Days, count: number): Days {
  const from = addDays(known.to, 1 - count);
  return { from: from > known.from ? from : known.from, to: known.to };
}

/** null when the dates cannot be used. */
export const chosenDays = (from: string, to: string) => resolveRange({ preset: "custom", from, to });

/**
 * Visits of one campaign: those that its ads' links identify. Otherwise every visit,
 * less those of the WhatsApp ads.
 */
function countVisits(rows: VisitDay[], ads: Ad[], { campaignId, withMessaging }: MarketingFilters): VisitFigures {
  const from = (chosen: Ad[]) => {
    const ids = new Set(chosen.map((ad) => ad.id));
    return addVisits(rows.filter(({ adId }) => adId !== null && ids.has(adId)));
  };
  if (campaignId !== null) return from(ads.filter((ad) => ad.campaignId === campaignId));
  const all = addVisits(rows.filter(({ adId }) => adId === null));
  if (withMessaging) return all;
  const left = from(ads.filter((ad) => ad.messaging));
  for (const key of VISIT_FIGURES) all[key] = Math.max(0, all[key] - left[key]);
  return all;
}

const bySpend = (a: Row, b: Row) => b.figures.spend - a.figures.spend;

function rowsPer(data: MarketingData, days: MarketingData["adDays"], key: "id" | "campaignId"): Row[] {
  const ads = new Map(data.ads.map((ad) => [ad.id, ad]));
  const groups = new Map<string, { members: Set<Ad>; days: MarketingData["adDays"] }>();
  for (const day of days) {
    const ad = ads.get(day.adId);
    if (!ad) continue;
    const group = groups.get(ad[key]) ?? { members: new Set<Ad>(), days: [] };
    group.members.add(ad);
    group.days.push(day);
    groups.set(ad[key], group);
  }
  return [...groups].map(([id, group]): Row => {
    const [ad, second] = group.members;
    const dates = group.days.map((d) => d.day).sort();
    return {
      id,
      name: key === "id" ? ad.name : ad.campaign,
      campaign: ad.campaign,
      market: ad.market,
      reach: second ? null : ad.reach,
      first: dates[0],
      last: dates.at(-1)!,
      figures: addAds(group.days),
    };
  }).sort(bySpend);
}

/** Meta leaves a campaign "on" when all of its ads are off. */
function stateOf({ on, from, to }: Campaign, ads: CampaignAd[], now: Date): CampaignState {
  if (to !== null && Date.parse(to) <= now.getTime()) return "ended";
  if (!on || !ads.some((ad) => ad.content?.on)) return "paused";
  return Date.parse(from) > now.getTime() ? "planned" : "running";
}

const isCurrent = ({ state }: CampaignCard) => state === "running" || state === "planned";

function cardsOf(data: MarketingData, rows: Row[], now: Date): CampaignCard[] {
  const details = new Map(data.campaigns.map((campaign) => [campaign.id, campaign]));
  const contents = new Map(data.ads.map((ad) => [ad.id, ad]));
  const ads = rowsPer(data, data.adDays, "id");
  return rows
    .flatMap((row) => {
      const campaign = details.get(row.id);
      if (!campaign) return [];
      const own = ads
        .filter(({ id }) => contents.get(id)?.campaignId === row.id)
        .map(({ id, name, figures }) => ({ id, name, figures, content: contents.get(id)?.content ?? null }));
      return [{ row, details: campaign, state: stateOf(campaign, own, now), ads: own }];
    })
    .sort((a, b) => Number(isCurrent(b)) - Number(isCurrent(a)) || b.details.from.localeCompare(a.details.from));
}

function timelineOf(rows: MarketingData["adDays"], days: Days): MarketingReport["timeline"] {
  const unit = lengthOf(days) > LONG_PERIOD_DAYS ? "week" : "day";
  const step = unit === "week" ? 7 : 1;
  const points: MarketingReport["timeline"]["points"] = [];
  for (let date = days.from; date <= days.to; date = addDays(date, step)) points.push({ date, spend: 0, sales: 0 });
  for (const { day, spend, sales } of rows) {
    const point = points[Math.floor((lengthOf({ from: days.from, to: day }) - 1) / step)];
    point.spend += spend;
    point.sales += sales;
  }
  return { unit, points };
}

export function marketingReport(data: MarketingData, filters: MarketingFilters, now = new Date()): MarketingReport {
  const { days, market, campaignId } = filters;
  const before = previousDays(days);
  const marketOf = new Map(data.ads.map((ad) => [ad.id, ad]));
  const inCampaign = (adId: string) => campaignId === null || marketOf.get(adId)?.campaignId === campaignId;

  const adsOf = (span: Days, of: MarketFilter) =>
    data.adDays.filter(within(span)).filter((d) => inCampaign(d.adId) && (of === "all" || marketOf.get(d.adId)?.market === of));
  const siteOf = (span: Days, of: MarketFilter) =>
    countVisits(data.visits.filter(within(span)).filter((v) => of === "all" || v.market === of), data.ads, filters);

  const { ads, site } = data.sources;
  const covers = (span: Days | null) => span !== null && span.from <= before.from && span.to >= before.to;
  const side = (of: MarketFilter): Side => ({ ads: addAds(adsOf(days, of)), site: siteOf(days, of) });
  const shown = site && { from: site.from > days.from ? site.from : days.from, to: site.to < days.to ? site.to : days.to };
  const adDays = adsOf(days, market);
  const campaigns = rowsPer(data, data.adDays, "campaignId").filter((c) => market === "all" || c.market === market);

  return {
    days,
    current: side(market),
    previous: {
      ads: covers(ads) ? addAds(adsOf(before, market)) : null,
      site: covers(site) ? siteOf(before, market) : null,
    },
    timeline: timelineOf(adDays, days),
    ads: rowsPer(data, adDays, "id"),
    markets: { IL: side("IL"), US: side("US") },
    campaigns,
    cards: cardsOf(data, campaigns.filter((c) => campaignId === null || c.id === campaignId), now),
    siteDays: shown && shown.from <= shown.to ? shown : null,
  };
}
