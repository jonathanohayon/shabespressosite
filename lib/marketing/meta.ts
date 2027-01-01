/**
 * The ads' figures, from Meta's Insights API. Reads only: nothing here can change an ad.
 * https://developers.facebook.com/docs/marketing-api/insights
 * Errors never carry Meta's reply, nor the token.
 */
import "server-only";

import type { Ad, AdDay, Market, Span } from "./types";

const BASE = "https://graph.facebook.com/v26.0";
const TIMEOUT_MS = 60_000;
const MAX_PAGES = 50;
/** A campaign shown in several countries belongs to one of them from this share of its cost. */
const MAIN_SHARE = 2 / 3;

/** null = not set up: the page then lives on the figures loaded by hand. */
export function metaConfig() {
  const { META_ADS_TOKEN: token, META_AD_ACCOUNT_ID: account } = process.env;
  return token && account ? { token, account: account.replace(/^act_/, "") } : null;
}
export type Config = NonNullable<ReturnType<typeof metaConfig>>;

type Counted = { action_type: string; value: string }[] | undefined;
type Insight = {
  ad_id: string; ad_name: string; campaign_id: string; campaign_name: string; date_start: string; country?: string;
  spend?: string; impressions?: string; reach?: string; actions?: Counted; action_values?: Counted;
  video_play_actions?: Counted; video_avg_time_watched_actions?: Counted;
  video_p25_watched_actions?: Counted; video_p50_watched_actions?: Counted;
  video_p75_watched_actions?: Counted; video_p100_watched_actions?: Counted;
};

/** Every row of one list of the ad account. */
export async function readList<Row>({ token, account }: Config, list: string, params: Record<string, string>): Promise<Row[]> {
  const rows: Row[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const search = new URLSearchParams({ ...params, ...(after ? { after } : {}) });
    const res = await fetch(`${BASE}/act_${account}/${list}?${search}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => null)) as
      | { data?: Row[]; paging?: { next?: string; cursors?: { after?: string } }; error?: { code?: number } }
      | null;
    if (!res.ok || !body?.data) throw Object.assign(new Error("Meta refused"), { code: `META_${body?.error?.code ?? res.status}` });
    rows.push(...body.data);
    after = body.paging?.next ? body.paging.cursors?.after : undefined;
    if (!after) return rows;
  }
  throw Object.assign(new Error("Too many pages"), { code: "META_PAGES" });
}

const insights = (config: Config, params: Record<string, string>) =>
  readList<Insight>(config, "insights", { limit: "500", use_unified_attribution_setting: "true", ...params });

const count = (list: Counted, type?: string) =>
  (list ?? []).filter((a) => type === undefined || a.action_type === type).reduce((sum, a) => sum + Number(a.value), 0);

const SALE = "offsite_conversion.fb_pixel_purchase";

export function toAdDay(row: Insight): AdDay {
  const plays = count(row.video_play_actions);
  return {
    adId: row.ad_id,
    day: row.date_start,
    spend: Number(row.spend ?? 0),
    impressions: Number(row.impressions ?? 0),
    clicks: count(row.actions, "link_click"),
    carts: count(row.actions, "omni_add_to_cart"),
    checkouts: count(row.actions, "omni_initiated_checkout"),
    sales: count(row.actions, SALE),
    revenue: count(row.action_values, SALE),
    reactions: count(row.actions, "post_reaction"),
    comments: count(row.actions, "comment"),
    shares: count(row.actions, "post"),
    saves: count(row.actions, "onsite_conversion.post_save"),
    plays,
    p25: count(row.video_p25_watched_actions),
    p50: count(row.video_p50_watched_actions),
    p75: count(row.video_p75_watched_actions),
    p100: count(row.video_p100_watched_actions),
    watched: plays * count(row.video_avg_time_watched_actions),
  };
}

/** The country that takes most of a campaign's cost; "other" when none does. */
export function marketsOf(rows: Pick<Insight, "campaign_id" | "country" | "spend">[]): Map<string, Market> {
  const byCampaign = new Map<string, Map<string, number>>();
  for (const { campaign_id, country = "", spend } of rows) {
    const costs = byCampaign.get(campaign_id) ?? new Map<string, number>();
    costs.set(country, (costs.get(country) ?? 0) + Number(spend ?? 0));
    byCampaign.set(campaign_id, costs);
  }
  return new Map([...byCampaign].map(([id, costs]) => {
    const total = [...costs.values()].reduce((a, b) => a + b, 0);
    const main = (["IL", "US"] as const).find((c) => total > 0 && (costs.get(c) ?? 0) / total >= MAIN_SHARE);
    return [id, main ?? "other"];
  }));
}

/** Throws when Meta does not answer, or refuses. */
export async function readMeta(config: Config, span: Span): Promise<{ ads: Ad[]; days: AdDay[] }> {
  const rows = await insights(config, {
    level: "ad",
    time_increment: "1",
    time_range: JSON.stringify({ since: span.from, until: span.to }),
    fields: [
      "ad_id", "ad_name", "campaign_id", "campaign_name", "spend", "impressions", "actions", "action_values", "video_play_actions",
      "video_p25_watched_actions", "video_p50_watched_actions", "video_p75_watched_actions", "video_p100_watched_actions",
      "video_avg_time_watched_actions",
    ].join(","),
  });
  if (!rows.length) return { ads: [], days: [] };
  const sinceStart = { date_preset: "maximum" };
  const reached = await insights(config, { ...sinceStart, level: "ad", fields: "ad_id,reach" });
  const markets = marketsOf(await insights(config, { ...sinceStart, level: "campaign", breakdowns: "country", fields: "campaign_id,spend" }));
  const reach = new Map(reached.map((r) => [r.ad_id, r.reach === undefined ? null : Number(r.reach)]));
  const latest = new Map(rows.map((r) => [r.ad_id, r]));
  return {
    days: rows.map(toAdDay),
    ads: [...latest.values()].map((r) => ({
      id: r.ad_id,
      name: r.ad_name,
      campaignId: r.campaign_id,
      campaign: r.campaign_name,
      market: markets.get(r.campaign_id) ?? "other",
      reach: reach.get(r.ad_id) ?? null,
      messaging: false,
    })),
  };
}
