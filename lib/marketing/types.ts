/** Ads and visits, as the marketing page reads them. Browser-safe: no customer, only counts. */

import type { ShopDate } from "@/lib/catalog/dates";

/** "other": another country, or an ad shown in several. */
export const MARKETS = ["IL", "US", "other"] as const;
export type Market = (typeof MARKETS)[number];

/** Counted by Meta, for one ad on one day. Money in shekels, with decimals. */
export const AD_FIGURES = [
  "spend", "impressions", "clicks", "carts", "checkouts", "sales", "revenue",
  "reactions", "comments", "shares", "saves",
  "plays", "p25", "p50", "p75", "p100",
  /** Seconds watched by everyone together: the average time cannot be added up. */
  "watched",
] as const;
export type AdFigures = Record<(typeof AD_FIGURES)[number], number>;

/** Sessions that reached each step of the shop. */
export const VISIT_FIGURES = ["visits", "products", "carts", "checkouts", "orders"] as const;
export type VisitFigures = Record<(typeof VISIT_FIGURES)[number], number>;

export type Ad = {
  id: string;
  name: string;
  campaignId: string;
  campaign: string;
  market: Market;
  /** People who saw it since its start. Never to be added up: the same person sees several ads. */
  reach: number | null;
  /** It invites to write on WhatsApp, so its visitors hardly buy on the site. */
  messaging: boolean;
  /** What people see. Absent from figures read before it was kept. */
  content?: AdContent;
};

export type AdContent = {
  kind: "image" | "video" | "carousel";
  /** Its own switch is on. It shows only while its campaign runs too. */
  on: boolean;
  text: string;
  title: string;
  description: string;
  /** Meta's name for it, such as SHOP_NOW. */
  button: string | null;
  /** The page that it opens. */
  site: string | null;
  /** A `Picture`: the image itself, or a still of the video. */
  picture: string | null;
  cards: { title: string; picture: string | null }[];
  /** The Facebook post, as page_post. */
  post: string | null;
  /** The address of the Instagram post. */
  instagram: string | null;
};
export const EMPTY_CONTENT: AdContent = {
  kind: "image", on: false, text: "", title: "", description: "", button: null, site: null, picture: null, cards: [], post: null, instagram: null,
};

export type Campaign = {
  id: string;
  name: string;
  /** The ad account, which the links to Meta need. */
  account: string;
  /** Meta's name for it, such as OUTCOME_SALES. */
  goal: string;
  on: boolean;
  /** ISO 8601 in UTC; `to` null = no end set. */
  from: string;
  to: string | null;
  /** In shekels. One or the other, or neither. */
  dailyBudget: number | null;
  totalBudget: number | null;
  /** Countries and cities, in French. */
  places: string[];
  ages: { min: number; max: number } | null;
};

/** Kept here because Meta's own addresses stop working after a few days. */
export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type Picture = { id: string; type: (typeof PICTURE_TYPES)[number]; data: Uint8Array };

export type AdDay = AdFigures & { adId: string; day: ShopDate };

/** `adId` null = every visit of that market, those from ads included. */
export type VisitDay = VisitFigures & { day: ShopDate; market: Market; adId: string | null };

/** "ads": Meta. "site": the shop on Wix. */
export type SourceName = "ads" | "site";
export type Span = { from: ShopDate; to: ShopDate };

export type SourceState = Span & {
  /** ISO 8601 in UTC. */
  readAt: string;
  via: "file" | "live";
  /** Of the last reading, if it failed. */
  failedAt: string | null;
};

export type MarketingData = {
  ads: Ad[];
  adDays: AdDay[];
  visits: VisitDay[];
  campaigns: Campaign[];
  /** The pictures stored, by id. */
  pictures: string[];
  sources: Record<SourceName, SourceState | null>;
};

/** What the owner can load by hand. Each span is replaced as a whole. */
export type MarketingFile = {
  version: 1;
  /** When the figures were read from Meta and Wix. */
  readAt: string;
  ads: Ad[];
  adDays: AdDay[];
  visits: VisitDay[];
  /** Both absent from the first files. */
  campaigns: Campaign[];
  pictures: Picture[];
  spans: Record<SourceName, Span>;
};
