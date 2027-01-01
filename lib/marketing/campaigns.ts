/**
 * What the campaigns are and what their ads show, from Meta's Marketing API. Reads only.
 * https://developers.facebook.com/docs/marketing-api/reference/adcreative
 */
import "server-only";

import { readList, type Config } from "./meta";
import { EMPTY_CONTENT, PICTURE_TYPES, type AdContent, type Campaign, type Picture } from "./types";

/** Wide enough for a card on a phone, light enough to keep. */
const STILL_SIZE = "480";
const MAX_PICTURE = 3_000_000;
const PICTURE_TIMEOUT_MS = 20_000;
const PICTURE_HOST = /\.(fbcdn\.net|cdninstagram\.com)$/;

type Place = { name?: string; address_string?: string };
export type RawCampaign = {
  id: string; name: string; objective?: string; status?: string; start_time?: string; stop_time?: string; created_time: string;
  daily_budget?: string; lifetime_budget?: string;
  adsets?: { data: {
    status?: string; daily_budget?: string; lifetime_budget?: string; end_time?: string;
    targeting?: {
      age_min?: number; age_max?: number;
      geo_locations?: { countries?: string[]; regions?: Place[]; cities?: Place[]; neighborhoods?: Place[]; custom_locations?: Place[] };
    };
  }[] };
};
type Link = { link?: string; message?: string; name?: string; description?: string; child_attachments?: { name?: string; image_hash?: string }[] };
type Video = { message?: string; title?: string; link_description?: string; call_to_action?: { value?: { link?: string } } };
type Words = { text?: string }[];
export type RawCreative = {
  id: string; object_type?: string; body?: string; title?: string; video_id?: string; thumbnail_url?: string;
  call_to_action_type?: string; effective_object_story_id?: string; instagram_permalink_url?: string;
  object_story_spec?: { link_data?: Link; video_data?: Video };
  asset_feed_spec?: {
    bodies?: Words; titles?: Words; descriptions?: Words; videos?: unknown[];
    link_urls?: { website_url?: string }[]; call_to_action_types?: string[];
  };
};

/** Meta counts budgets in agorot; "0" = none. */
const shekels = (amount: string | undefined) => (Number(amount) > 0 ? Number(amount) / 100 : null);
const country = new Intl.DisplayNames("fr", { type: "region" });
/** "12 Some St, Brooklyn, NY, United States" → "Brooklyn, NY". */
const town = ({ name = "", address_string: address = "" }: Place) => {
  const parts = (address || name).split(", ");
  return parts.length > 3 ? parts.slice(-3, -1).join(", ") : name || address;
};

export function toCampaign(raw: RawCampaign, account: string): Campaign {
  const sets = raw.adsets?.data ?? [];
  const running = sets.filter((set) => set.status === "ACTIVE");
  const add = (key: "daily_budget" | "lifetime_budget") =>
    (running.length ? running : sets).reduce((sum, set) => sum + (shekels(set[key]) ?? 0), 0) || null;
  const places = sets.flatMap(({ targeting }) => {
    const { countries = [], regions = [], cities = [], neighborhoods = [], custom_locations = [] } = targeting?.geo_locations ?? {};
    return [...countries.map((code) => country.of(code) ?? code), ...[...regions, ...cities, ...neighborhoods, ...custom_locations].map(town)];
  });
  const ages = sets.flatMap(({ targeting }) => (targeting?.age_min && targeting.age_max ? [{ min: targeting.age_min, max: targeting.age_max }] : []));
  const instant = (at: string | undefined) => (at ? new Date(at).toISOString() : null);
  return {
    id: raw.id,
    name: raw.name,
    account,
    goal: raw.objective ?? "",
    on: raw.status === "ACTIVE",
    from: instant(raw.start_time ?? raw.created_time)!,
    to: instant(raw.stop_time),
    dailyBudget: shekels(raw.daily_budget) ?? add("daily_budget"),
    totalBudget: shekels(raw.lifetime_budget) ?? add("lifetime_budget"),
    places: [...new Set(places)].filter(Boolean),
    ages: ages.length ? { min: Math.min(...ages.map((a) => a.min)), max: Math.max(...ages.map((a) => a.max)) } : null,
  };
}

const stillId = (creative: RawCreative) => `still-${creative.id}`;

export function toContent(creative: RawCreative, on: boolean): AdContent {
  const { link_data: link, video_data: video } = creative.object_story_spec ?? {};
  const feed = creative.asset_feed_spec;
  const cards = (link?.child_attachments ?? []).map(({ name = "", image_hash }) => ({ title: name, picture: image_hash ?? null }));
  const site = link?.link ?? video?.call_to_action?.value?.link ?? feed?.link_urls?.[0]?.website_url;
  const isVideo = Boolean(creative.video_id || feed?.videos?.length || creative.object_type === "VIDEO");
  return {
    ...EMPTY_CONTENT,
    kind: cards.length > 1 ? "carousel" : isVideo ? "video" : "image",
    on,
    text: creative.body || link?.message || video?.message || feed?.bodies?.[0]?.text || "",
    title: creative.title || link?.name || video?.title || feed?.titles?.[0]?.text || "",
    description: (link?.description ?? video?.link_description ?? feed?.descriptions?.[0]?.text ?? "").trim(),
    button: creative.call_to_action_type ?? feed?.call_to_action_types?.[0] ?? null,
    site: site && /^https?:\/\//.test(site) ? site : null,
    picture: creative.thumbnail_url ? stillId(creative) : null,
    cards,
    post: creative.effective_object_story_id ?? null,
    instagram: creative.instagram_permalink_url?.startsWith("https://www.instagram.com/") ? creative.instagram_permalink_url : null,
  };
}

/** `pictures`: where to fetch them now, by id. Those addresses soon stop working. */
export async function readCampaigns(config: Config) {
  const [campaigns, ads, creatives] = await Promise.all([
    readList<RawCampaign>(config, "campaigns", {
      limit: "100",
      fields: "id,name,objective,status,start_time,stop_time,created_time,daily_budget,lifetime_budget,"
        + "adsets.limit(50){status,daily_budget,lifetime_budget,end_time,targeting{age_min,age_max,geo_locations}}",
    }),
    readList<{ id: string; status?: string; creative?: { id: string } }>(config, "ads", { limit: "200", fields: "id,status,creative{id}" }),
    readList<RawCreative>(config, "adcreatives", {
      limit: "50",
      thumbnail_width: STILL_SIZE,
      thumbnail_height: STILL_SIZE,
      fields: "id,object_type,body,title,video_id,thumbnail_url,call_to_action_type,effective_object_story_id,instagram_permalink_url,object_story_spec,asset_feed_spec",
    }),
  ]);
  const byId = new Map(creatives.map((creative) => [creative.id, creative]));
  const contents = new Map<string, AdContent>();
  const pictures = new Map<string, string>();
  for (const { id, status, creative } of ads) {
    const shown = creative && byId.get(creative.id);
    if (!shown) continue;
    contents.set(id, toContent(shown, status === "ACTIVE"));
    if (shown.thumbnail_url) pictures.set(stillId(shown), shown.thumbnail_url);
  }
  const hashes = [...new Set([...contents.values()].flatMap(({ cards }) => cards.flatMap(({ picture }) => picture ?? [])))];
  if (hashes.length) {
    const images = await readList<{ hash: string; url?: string }>(config, "adimages", { limit: "100", hashes: JSON.stringify(hashes), fields: "hash,url" });
    for (const { hash, url } of images) if (url) pictures.set(hash, url);
  }
  return { campaigns: campaigns.map((raw) => toCampaign(raw, config.account)), contents, pictures };
}

/** null when the picture cannot be had: the page does without it. */
export async function fetchPicture(id: string, address: string): Promise<Picture | null> {
  try {
    const url = new URL(address);
    if (url.protocol !== "https:" || !PICTURE_HOST.test(url.hostname)) return null;
    const res = await fetch(address, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(PICTURE_TIMEOUT_MS) });
    const type = PICTURE_TYPES.find((known) => res.headers.get("content-type")?.startsWith(known));
    if (!res.ok || !type || Number(res.headers.get("content-length")) > MAX_PICTURE) return null;
    const data = new Uint8Array(await res.arrayBuffer());
    return data.length > 0 && data.length <= MAX_PICTURE ? { id, type, data } : null;
  } catch {
    return null;
  }
}
