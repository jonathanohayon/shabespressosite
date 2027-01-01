/**
 * The visits of the shop on Wix, step by step. Reads only.
 * https://dev.wix.com/docs/api-reference/business-management/analytics/semantic-models/introduction
 */
import "server-only";

import { shopDate, type ShopDate } from "@/lib/catalog/dates";
import type { Market, Span, VisitDay, VisitFigures } from "./types";

const BASE = "https://www.wixapis.com/analytics/semantic-model/v3/semantic-models";
const TIMEOUT_MS = 60_000;
const PAGE = 1000;
const MAX_PAGES = 20;

/** null = not set up, or the shop on Wix is closed. */
export function wixConfig() {
  const { WIX_API_KEY: key, WIX_SITE_ID: site } = process.env;
  return key && site ? { key, site } : null;
}
type Config = NonNullable<ReturnType<typeof wixConfig>>;

const DAY = "traffic.created_timeframe"; // by day unless told otherwise
const COUNTRY = "traffic.country_name";
/** In the links of the ads: the number of the ad. */
const AD = "traffic.utm_content";
const MEASURES: Record<keyof VisitFigures, string> = {
  visits: "traffic.sessions_count",
  products: "traffic.product_views_sessions_count",
  carts: "traffic.cart_views_sessions_count",
  checkouts: "traffic.checkout_sessions_count",
  orders: "traffic.orders_count",
};

type Cell = { stringValue?: string; numericValue?: number; timestampValue?: string };
export type WixRow = { fields: Record<string, Cell | undefined> };

async function call<T>({ key, site }: Config, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: key, "wix-site-id": site, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw Object.assign(new Error("Wix refused"), { code: `WIX_${res.status}` });
  return (await res.json()) as T;
}

/** The instant at which that day starts in the shop's time zone, summer or winter. */
export function startOfDay(day: ShopDate): string {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  const at = [3, 2].map((hours) => new Date(midnight - hours * 3_600_000)).find((d) => shopDate(d) === day);
  return at!.toISOString();
}

const marketOf = (country: string | undefined): Market =>
  country === "Israel" ? "IL" : country === "United States" ? "US" : "other";

/** Adds up the countries of each market. With `byAd`, keeps only the visits that name an ad. */
export function toVisits(rows: WixRow[], byAd: boolean): VisitDay[] {
  const visits = new Map<string, VisitDay>();
  for (const { fields } of rows) {
    const at = fields[DAY]?.timestampValue;
    const adId = byAd ? (fields[AD]?.stringValue ?? "") : null;
    if (!at || (adId !== null && !/^\d{15,25}$/.test(adId))) continue;
    const day = shopDate(new Date(at));
    const market = marketOf(fields[COUNTRY]?.stringValue);
    const id = `${day} ${market} ${adId}`;
    const visit = visits.get(id) ?? { day, market, adId, visits: 0, products: 0, carts: 0, checkouts: 0, orders: 0 };
    for (const key of Object.keys(MEASURES) as (keyof VisitFigures)[]) visit[key] += fields[MEASURES[key]]?.numericValue ?? 0;
    visits.set(id, visit);
  }
  return [...visits.values()];
}

/** Throws when Wix does not answer, or refuses. `after`: the day that follows the last one. */
export async function readWix(config: Config, span: Span, after: ShopDate): Promise<VisitDay[]> {
  const { semanticModels } = await call<{ semanticModels: { id: string; slug: string }[] }>(config, "");
  const model = semanticModels.find(({ slug }) => slug === "conversion-lite");
  if (!model) throw Object.assign(new Error("No such model"), { code: "WIX_MODEL" });

  const read = async (fields: string[]) => {
    const rows: WixRow[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { results } = await call<{ results: WixRow[] }>(config, "/query-data", {
        semanticModelId: model.id,
        interval: { start: startOfDay(span.from), end: startOfDay(after), timezone: "Asia/Jerusalem" },
        fields: [...fields, ...Object.values(MEASURES)],
        paging: { limit: PAGE, offset: page * PAGE },
      });
      rows.push(...results);
      if (results.length < PAGE) return rows;
    }
    throw Object.assign(new Error("Too many pages"), { code: "WIX_PAGES" });
  };
  const everyone = await read([DAY, COUNTRY]);
  // Wix leaves out a field it does not know, without an error: nothing must then replace the stored days.
  if (everyone.some(({ fields }) => !fields[DAY] || !fields[MEASURES.visits])) {
    throw Object.assign(new Error("Fields missing"), { code: "WIX_FIELDS" });
  }
  return [...toVisits(everyone, false), ...toVisits(await read([DAY, COUNTRY, AD]), true)];
}
