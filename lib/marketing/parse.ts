/** Checks a file of figures before anything is stored. Pure. */

import { isShopDate } from "@/lib/catalog/dates";
import {
  AD_FIGURES, MARKETS, PICTURE_TYPES, VISIT_FIGURES,
  type Ad, type AdContent, type AdDay, type Campaign, type Market, type MarketingFile, type Picture, type Span, type VisitDay,
} from "./types";

const MAX_ROWS = 20_000;
const AD_ID = /^\d{5,25}$/;
const PICTURE_ID = /^[\w-]{1,64}$/;
const META_WORD = /^[A-Z_]{1,40}$/;
const MAX_PICTURE = 3_000_000;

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

const isText = (value: unknown): value is string => typeof value === "string" && value.length <= 5000;
const isOptional = <T>(check: (value: unknown) => value is T) => (value: unknown): value is T | null => value === null || check(value);
const matches = (pattern: RegExp) => (value: unknown): value is string => typeof value === "string" && value.length <= 2000 && pattern.test(value);
export const isPictureId = matches(PICTURE_ID);
const isInstant = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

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

/** Addresses end up in links: nothing but the web, and for a post nothing but its own site. */
function parseContent(raw: Raw): AdContent | null {
  const { kind, on, text, title, description, button, site, picture, post, instagram } = raw;
  const cards = rows(raw.cards, (card) =>
    isText(card.title) && isOptional(isPictureId)(card.picture) ? { title: card.title, picture: card.picture } : null);
  if (kind !== "image" && kind !== "video" && kind !== "carousel") return null;
  if (typeof on !== "boolean" || !isText(text) || !isText(title) || !isText(description) || !cards) return null;
  if (!isOptional(matches(META_WORD))(button) || !isOptional(matches(/^https?:\/\//))(site) || !isOptional(isPictureId)(picture)) return null;
  if (!isOptional(matches(/^\d+_\d+$/))(post) || !isOptional(matches(/^https:\/\/www\.instagram\.com\//))(instagram)) return null;
  return { kind, on, text, title, description, button, site, picture, cards, post, instagram };
}

const parseCampaign = (raw: Raw): Campaign | null => {
  const { id, name, account, goal, on, from, to, dailyBudget, totalBudget, places, ages } = raw;
  if (!isId(id) || !isName(name) || !isId(account) || !matches(META_WORD)(goal) || typeof on !== "boolean") return null;
  if (!isInstant(from) || !isOptional(isInstant)(to) || !isOptional(isCount)(dailyBudget) || !isOptional(isCount)(totalBudget)) return null;
  if (!Array.isArray(places) || places.length > 100 || !places.every(isName)) return null;
  const range = isObject(ages) && isCount(ages.min) && isCount(ages.max) ? { min: ages.min, max: ages.max } : null;
  if (ages !== null && !range) return null;
  return { id, name, account, goal, on, from, to, dailyBudget, totalBudget, places, ages: range };
};

const parsePicture = (raw: Raw): Picture | null => {
  const { id, type, data } = raw;
  if (!isPictureId(id) || !PICTURE_TYPES.includes(type as Picture["type"]) || typeof data !== "string") return null;
  const bytes = Buffer.from(data, "base64");
  return bytes.length > 0 && bytes.length <= MAX_PICTURE ? { id, type: type as Picture["type"], data: new Uint8Array(bytes) } : null;
};

const parseAd = (raw: Raw): Ad | null => {
  const { id, name, campaignId, campaign, market, reach, messaging } = raw;
  if (!isId(id) || !isId(campaignId) || !isName(name) || !isName(campaign) || !isMarket(market)) return null;
  if ((reach !== null && !isCount(reach)) || typeof messaging !== "boolean") return null;
  const ad = { id, name, campaignId, campaign, market, reach, messaging };
  if (raw.content === undefined) return ad;
  const content = isObject(raw.content) ? parseContent(raw.content) : null;
  return content && { ...ad, content };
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
  const campaigns = rows(value.campaigns ?? [], parseCampaign);
  const pictures = rows(value.pictures ?? [], parsePicture);
  if (!campaigns || !pictures || !unique(campaigns.map((c) => c.id)) || !unique(pictures.map((p) => p.id))) return null;
  return { version: 1, readAt: new Date(readAt).toISOString(), ads, adDays, visits, campaigns, pictures, spans: { ads: adSpan, site: siteSpan } };
}
