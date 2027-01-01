/** Made-up ads and visits, for tests and local screens. Never reached in production. */

import { addDays, shopDate } from "@/lib/catalog/dates";
import { EMPTY_CONTENT, type Ad, type AdContent, type AdDay, type Campaign, type MarketingData, type Picture, type VisitDay } from "./types";

const DAYS = 90;

/** From 0.6 to 1.4, always the same for the same number. */
const wave = (n: number) => 1 + 0.4 * Math.sin(n * 2.4);

type Sample = Ad & { start: number; end: number; spend: number; costPerSale: number | null; video: boolean };

const sample = (n: number, ad: Partial<Sample> & Pick<Sample, "name" | "campaign" | "start" | "end" | "spend" | "costPerSale">): Sample => ({
  id: `10000000000000${n}`, campaignId: `2000000000000${ad.campaign.length}`, market: "IL", reach: 1200 * n, messaging: false, video: true, ...ad,
});

/** `start` and `end` in days before today. */
const SAMPLES: Sample[] = [
  sample(1, { name: "Exemple, vidéo de fête", campaign: "Exemple, fêtes Israël", start: 60, end: 35, spend: 40, costPerSale: 20 }),
  sample(2, { name: "Exemple, image de cuisine", campaign: "Exemple, fêtes Israël", start: 60, end: 35, spend: 15, costPerSale: 45, video: false }),
  sample(3, { name: "Exemple, vidéo en anglais", campaign: "Exemple, États-Unis", market: "US", start: 50, end: 20, spend: 50, costPerSale: 100 }),
  sample(4, { name: "Exemple, visites du site", campaign: "Exemple, trafic", market: "other", start: 18, end: 8, spend: 20, costPerSale: null, video: false }),
  sample(5, { name: "Exemple, nouvelle vidéo", campaign: "Exemple, lancement de saison", start: 1, end: 0, spend: 30, costPerSale: 60 }),
  sample(6, { name: "Exemple, pub WhatsApp", campaign: "Exemple, messages", messaging: true, start: 40, end: 30, spend: 10, costPerSale: null, video: false }),
];

function adDay(ad: Sample, back: number, day: string): AdDay {
  const spend = Math.round(ad.spend * wave(back + ad.name.length) * 100) / 100;
  const impressions = Math.round(spend * 50);
  const before = (n: number) => (ad.costPerSale ? Math.floor((n * ad.spend) / ad.costPerSale) : 0);
  const sales = before(ad.start - back + 1) - before(ad.start - back);
  const plays = ad.video ? Math.round(impressions * 0.9) : 0;
  const seen = (share: number) => Math.round(plays * share);
  return {
    adId: ad.id, day, spend, impressions, clicks: Math.round(impressions * 0.02), carts: sales * 2, checkouts: sales + (back % 2), sales,
    revenue: sales * 300, reactions: back % 3, comments: back % 9 ? 0 : 1, shares: back % 4 ? 0 : 1, saves: back % 5 ? 0 : 1,
    plays, p25: seen(0.3), p50: seen(0.16), p75: seen(0.09), p100: seen(0.04 + ad.name.length / 1000), watched: plays * 5,
  };
}

/** A grey square. */
export const fakePicture = (id: string): Picture | null =>
  id.startsWith("sample-")
    ? { id, type: "image/png", data: Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGM4AwAAzgDN1GaQsAAAAABJRU5ErkJggg==", "base64")) }
    : null;

const contentOf = (ad: Sample): AdContent => ({
  ...EMPTY_CONTENT,
  kind: ad.video ? "video" : ad.end === 35 ? "carousel" : "image",
  on: ad.end < 10,
  title: ad.name,
  text: "Exemple de texte d’une pub.\nIl peut tenir sur plusieurs lignes.",
  button: ad.messaging ? "WHATSAPP_MESSAGE" : "SHOP_NOW",
  site: "https://example.test/",
  picture: ad.id.endsWith("3") ? null : `sample-${ad.id}`,
  cards: !ad.video && ad.end === 35 ? [1, 2, 3].map((n) => ({ title: `Image ${n}`, picture: `sample-${n}` })) : [],
  post: `1000_${ad.id}`,
});

function campaignOf(ad: Sample, today: string): Campaign {
  const at = (back: number) => `${addDays(today, -back)}T08:00:00.000Z`;
  return {
    id: ad.campaignId, name: ad.campaign, account: "100000000000000", goal: ad.costPerSale ? "OUTCOME_SALES" : "LINK_CLICKS", on: true,
    from: at(ad.start), to: ad.end ? at(ad.end) : null, dailyBudget: ad.costPerSale ? ad.spend : null, totalBudget: ad.costPerSale ? null : ad.spend * 10,
    places: [{ IL: "Israël", US: "États-Unis", other: "Canada" }[ad.market]], ages: { min: 18, max: 65 },
  };
}

export function fakeMarketing(now: Date): MarketingData {
  const today = shopDate(now);
  const from = addDays(today, 1 - DAYS);
  const adDays: AdDay[] = [];
  const visits: VisitDay[] = [];
  for (let back = DAYS - 1; back >= 0; back--) {
    const day = addDays(today, -back);
    for (const [market, usual, buying] of [["IL", 90, 0.5], ["US", 60, 0.2], ["other", 20, 0.1]] as const) {
      const count = Math.round(usual * wave(back));
      const carts = Math.round(count * 0.07);
      visits.push({ day, market, adId: null, visits: count, products: Math.round(count * 0.4), carts, checkouts: Math.round(carts * 0.6), orders: Math.round(carts * buying) });
    }
    for (const ad of SAMPLES.filter((a) => back <= a.start && back >= a.end)) {
      const figures = adDay(ad, back, day);
      adDays.push(figures);
      const landed = Math.round(figures.clicks * 0.4);
      visits.push({ day, market: ad.market, adId: ad.id, visits: landed, products: ad.messaging ? landed : Math.round(landed * 0.3), carts: figures.sales, checkouts: figures.sales, orders: figures.sales });
    }
  }
  const state = { from, to: today, readAt: now.toISOString(), via: "live" as const, failedAt: null };
  return {
    ads: SAMPLES.map((ad) => {
      const { id, name, campaignId, campaign, market, reach, messaging } = ad;
      return { id, name, campaignId, campaign, market, reach, messaging, content: contentOf(ad) };
    }),
    adDays,
    visits,
    campaigns: [...new Map(SAMPLES.map((ad) => [ad.campaignId, campaignOf(ad, today)])).values()],
    pictures: [...SAMPLES.map((ad) => `sample-${ad.id}`), "sample-1", "sample-2", "sample-3"],
    sources: { ads: state, site: state },
  };
}
