/** Checks a file of figures before anything is stored. Pure. */

import { isShopDate } from "@/lib/catalog/dates";
import {
  AD_FIGURES, MARKETS, VISIT_FIGURES,
  type Ad, type AdDay, type Market, type MarketingFile, type Span, type VisitDay,
} from "./types";

const MAX_ROWS = 20_000;
const AD_ID = /^\d{5,25}$/;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const isMarket = (value: unknown): value is Market => MARKETS.includes(value as Market);
const isId = (value: unknown): value is string => typeof value === "string" && AD_ID.test(value);
const isName = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 300;
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

function figures<K extends string>(raw: Raw, keys: readonly K[]): Record<K, number> | null {
  return keys.every((key) => isCount(raw[key]))
    ? (Object.fromEntries(keys.map((key) => [key, raw[key]])) as Record<K, number>)
    : null;
}

/** null as soon as one row is wrong. */
function rows<T>(value: unknown, parse: (raw: Raw) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_ROWS) return null;
  const parsed = value.map((row) => (isObject(row) ? parse(row) : null));
  return parsed.includes(null) ? null : (parsed as T[]);
}

function parseSpan(value: unknown): Span | null {
  if (!isObject(value) || !isShopDate(value.from) || !isShopDate(value.to) || value.from > value.to) return null;
  return { from: value.from, to: value.to };
}

const parseAd = (raw: Raw): Ad | null => {
  const { id, name, campaignId, campaign, market, reach, messaging } = raw;
  if (!isId(id) || !isId(campaignId) || !isName(name) || !isName(campaign) || !isMarket(market)) return null;
  if ((reach !== null && !isCount(reach)) || typeof messaging !== "boolean") return null;
  return { id, name, campaignId, campaign, market, reach, messaging };
};

const unique = (keys: string[]) => new Set(keys).size === keys.length;

export function parseMarketingFile(value: unknown): MarketingFile | null {
  if (!isObject(value) || value.version !== 1 || !isObject(value.spans)) return null;
  const { readAt } = value;
  if (typeof readAt !== "string" || Number.isNaN(Date.parse(readAt))) return null;
  const spans = { ads: parseSpan(value.spans.ads), site: parseSpan(value.spans.site) };
  if (!spans.ads || !spans.site) return null;
  const { ads: adSpan, site: siteSpan } = spans;
  const inside = (day: unknown, { from, to }: Span): day is string => isShopDate(day) && day >= from && day <= to;

  const ads = rows(value.ads, parseAd);
  if (!ads || !unique(ads.map((ad) => ad.id))) return null;
  const known = new Set(ads.map((ad) => ad.id));

  const adDays = rows(value.adDays, (raw): AdDay | null => {
    const counted = figures(raw, AD_FIGURES);
    const { adId, day } = raw;
    return counted && isId(adId) && known.has(adId) && inside(day, adSpan) ? { ...counted, adId, day } : null;
  });
  const visits = rows(value.visits, (raw): VisitDay | null => {
    const counted = figures(raw, VISIT_FIGURES);
    const { adId, day, market } = raw;
    return counted && (adId === null || isId(adId)) && inside(day, siteSpan) && isMarket(market)
      ? { ...counted, adId, day, market }
      : null;
  });
  if (!adDays || !visits) return null;
  if (!unique(adDays.map((d) => `${d.adId} ${d.day}`)) || !unique(visits.map((v) => `${v.day} ${v.market} ${v.adId}`))) return null;
  return { version: 1, readAt: new Date(readAt).toISOString(), ads, adDays, visits, spans: { ads: adSpan, site: siteSpan } };
}
