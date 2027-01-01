/** The stored figures of the ads and of the visits. */
import "server-only";

import type { PoolClient } from "pg";
import { query, transaction } from "@/lib/db";
import {
  EMPTY_CONTENT,
  type Ad, type AdContent, type AdDay, type Campaign, type MarketingData, type MarketingFile, type Picture,
  type SourceName, type SourceState, type Span, type VisitDay,
} from "./types";

type SourceRow = { source: SourceName; from: string; to: string; read_at: Date; via: SourceState["via"]; failed_at: Date | null };

const day = (column: string) => `to_char(${column}, 'YYYY-MM-DD')`;

export async function readSources(): Promise<MarketingData["sources"]> {
  const sources: MarketingData["sources"] = { ads: null, site: null };
  const rows = await query<SourceRow>(
    `SELECT source, ${day("first_day")} AS from, ${day("last_day")} AS to, read_at, via, failed_at FROM marketing_sources`,
  );
  for (const { source, from, to, read_at, via, failed_at } of rows) {
    sources[source] = { from, to, readAt: read_at.toISOString(), via, failedAt: failed_at?.toISOString() ?? null };
  }
  return sources;
}

export async function readMarketing(): Promise<MarketingData> {
  const [ads, adDays, visits, campaigns, pictures, sources] = await Promise.all([
    query<{ id: string; details: Omit<Ad, "id"> }>("SELECT id, details FROM marketing_ads"),
    query<{ adId: string; day: string; figures: Omit<AdDay, "adId" | "day"> }>(
      `SELECT ad_id AS "adId", ${day("day")} AS day, figures FROM marketing_ad_days ORDER BY marketing_ad_days.day`,
    ),
    query<{ day: string; market: VisitDay["market"]; adId: string | null; figures: Omit<VisitDay, "day" | "market" | "adId"> }>(
      `SELECT ${day("day")} AS day, market, nullif(ad_id, '') AS "adId", figures FROM marketing_visits ORDER BY marketing_visits.day`,
    ),
    query<{ id: string; details: Omit<Campaign, "id"> }>("SELECT id, details FROM marketing_campaigns"),
    readPictureIds(),
    readSources(),
  ]);
  return {
    ads: ads.map(({ id, details: { content, ...ad } }) => ({ ...ad, id, ...(content && { content: { ...EMPTY_CONTENT, ...content } }) })),
    adDays: adDays.map(({ figures, ...row }) => ({ ...figures, ...row })),
    visits: visits.map(({ figures, ...row }) => ({ ...figures, ...row })),
    campaigns: campaigns.map(({ id, details }) => ({ ...details, id })),
    pictures,
    sources,
  };
}

export const readPictureIds = async (): Promise<string[]> =>
  (await query<{ id: string }>("SELECT id FROM marketing_pictures")).map(({ id }) => id);

export async function readPicture(id: string): Promise<Picture | null> {
  const [picture] = await query<Picture>("SELECT id, type, data FROM marketing_pictures WHERE id = $1", [id]);
  return picture ?? null;
}

/** Widens the days known, and forgets an earlier failure. */
async function saveSource(client: PoolClient, source: SourceName, { from, to }: Span, readAt: string, via: SourceState["via"]) {
  await client.query(
    `INSERT INTO marketing_sources (source, first_day, last_day, read_at, via) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (source) DO UPDATE SET
       first_day = least(marketing_sources.first_day, excluded.first_day),
       last_day = greatest(marketing_sources.last_day, excluded.last_day),
       read_at = excluded.read_at, via = excluded.via, failed_at = NULL`,
    [source, from, to, readAt, via],
  );
}

async function saveAds(client: PoolClient, { ads, days, span }: { ads: Ad[]; days: AdDay[]; span: Span }) {
  await client.query(
    `INSERT INTO marketing_ads (id, details)
       SELECT ad->>'id', ad - 'id' FROM jsonb_array_elements($1::jsonb) AS ad
     ON CONFLICT (id) DO UPDATE SET details = marketing_ads.details || excluded.details`,
    [JSON.stringify(ads)],
  );
  await client.query("DELETE FROM marketing_ad_days WHERE day BETWEEN $1 AND $2", [span.from, span.to]);
  await client.query(
    `INSERT INTO marketing_ad_days (ad_id, day, figures)
       SELECT row->>'adId', (row->>'day')::date, row - 'adId' - 'day' FROM jsonb_array_elements($1::jsonb) AS row`,
    [JSON.stringify(days)],
  );
}

async function saveVisits(client: PoolClient, visits: VisitDay[], span: Span) {
  await client.query("DELETE FROM marketing_visits WHERE day BETWEEN $1 AND $2", [span.from, span.to]);
  await client.query(
    `INSERT INTO marketing_visits (day, market, ad_id, figures)
       SELECT (row->>'day')::date, row->>'market', coalesce(row->>'adId', ''), row - 'day' - 'market' - 'adId'
         FROM jsonb_array_elements($1::jsonb) AS row`,
    [JSON.stringify(visits)],
  );
}

async function saveCampaigns(client: PoolClient, campaigns: Campaign[]) {
  await client.query(
    `INSERT INTO marketing_campaigns (id, details)
       SELECT campaign->>'id', campaign - 'id' FROM jsonb_array_elements($1::jsonb) AS campaign
     ON CONFLICT (id) DO UPDATE SET details = excluded.details`,
    [JSON.stringify(campaigns)],
  );
}

const SAVE_PICTURE = `INSERT INTO marketing_pictures (id, type, data) VALUES ($1, $2, $3)
  ON CONFLICT (id) DO UPDATE SET type = excluded.type, data = excluded.data`;
const pictureValues = ({ id, type, data }: Picture) => [id, type, Buffer.from(data)];
export const storePicture = async (picture: Picture): Promise<void> => void (await query(SAVE_PICTURE, pictureValues(picture)));

/** A file loaded by hand. All of it, or nothing. */
export async function importMarketing({ ads, adDays, visits, campaigns, pictures, spans, readAt }: MarketingFile): Promise<void> {
  await transaction(async (client) => {
    await saveAds(client, { ads, days: adDays, span: spans.ads });
    await saveVisits(client, visits, spans.site);
    await saveCampaigns(client, campaigns);
    for (const picture of pictures) await client.query(SAVE_PICTURE, pictureValues(picture));
    await saveSource(client, "ads", spans.ads, readAt, "file");
    await saveSource(client, "site", spans.site, readAt, "file");
  });
}

/** One reading of Meta. */
export const storeAds = (ads: Ad[], days: AdDay[], span: Span, readAt: Date): Promise<void> =>
  transaction(async (client) => {
    await saveAds(client, { ads, days, span });
    await saveSource(client, "ads", span, readAt.toISOString(), "live");
  });

const isEmpty = (value: unknown) => value === null || value === "" || (Array.isArray(value) && !value.length);

/** What Meta leaves out of an answer, such as the text of a post, never erases what is known. */
export const storeCampaigns = (campaigns: Campaign[], contents: Map<string, AdContent>): Promise<void> =>
  transaction(async (client) => {
    await saveCampaigns(client, campaigns);
    const known = [...contents].map(([id, content]) => ({ id, content: Object.fromEntries(Object.entries(content).filter(([, v]) => !isEmpty(v))) }));
    await client.query(
      `UPDATE marketing_ads SET details = details || jsonb_build_object('content', coalesce(details->'content', '{}') || (ad->'content'))
         FROM jsonb_array_elements($1::jsonb) AS ad WHERE id = ad->>'id'`,
      [JSON.stringify(known)],
    );
  });

/** One reading of Wix. */
export const storeVisits = (visits: VisitDay[], span: Span, readAt: Date): Promise<void> =>
  transaction(async (client) => {
    await saveVisits(client, visits, span);
    await saveSource(client, "site", span, readAt.toISOString(), "live");
  });

/** The figures already stored stay; the page says that they are no longer refreshed. */
export async function noteFailure(source: SourceName, at: Date): Promise<void> {
  await query("UPDATE marketing_sources SET failed_at = $2 WHERE source = $1", [source, at]);
}
