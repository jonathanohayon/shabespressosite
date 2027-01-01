import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addMonths, lastDay, pick, weeksOf } from "@/components/admin/calendar";
import { formatPeriod } from "@/components/admin/format";
import { marketingAdvice } from "@/components/admin/marketing/advice";
import { createFakeAdminService } from "@/lib/admin/fake";
import { fetchPicture, readCampaigns, toCampaign, toContent } from "@/lib/marketing/campaigns";
import { fakeMarketing } from "@/lib/marketing/fake";
import { marketsOf, metaConfig, readMeta, toAdDay } from "@/lib/marketing/meta";
import { parseMarketingFile } from "@/lib/marketing/parse";
import { piecesToRead } from "@/lib/marketing/refresh";
import { costPerSale, knownDays, lastDays, marketingReport, type MarketingFilters } from "@/lib/marketing/report";
import { AD_FIGURES, EMPTY_CONTENT, type Ad, type AdContent, type AdDay, type Campaign, type MarketingData, type MarketingFile, type VisitDay } from "@/lib/marketing/types";
import { readWix, startOfDay, toVisits, wixConfig } from "@/lib/marketing/wix";

/* Made-up figures: this repository is public, the shop's own never come here. */

const ad = (n: number, more: Partial<Ad> = {}): Ad => ({
  id: `90000000000000${n}`, name: `Ad ${n}`, campaignId: `80000000000000${n}`, campaign: `Campaign ${n}`, market: "IL", reach: 10 * n, messaging: false, ...more,
});
const adDay = (n: number, day: string, more: Partial<AdDay> = {}): AdDay => ({
  ...(Object.fromEntries(AD_FIGURES.map((key) => [key, 0])) as Omit<AdDay, "adId" | "day">), adId: ad(n).id, day, ...more,
});
const visit = (day: string, market: VisitDay["market"], adId: string | null, [visits, products, carts, checkouts, orders]: number[]): VisitDay =>
  ({ day, market, adId, visits, products, carts, checkouts, orders });

const content = (more: Partial<AdContent> = {}): AdContent => ({ ...EMPTY_CONTENT, on: true, text: "Text", ...more });
const campaign = (n: number, more: Partial<Campaign> = {}): Campaign => ({
  id: ad(n).campaignId, name: ad(n).campaign, account: "70000000000001", goal: "OUTCOME_SALES", on: true,
  from: "2026-03-01T08:00:00.000Z", to: null, dailyBudget: 30, totalBudget: null, places: ["Israël"], ages: { min: 18, max: 65 }, ...more,
});

const state = { readAt: "2026-03-11T08:00:00.000Z", via: "file" as const, failedAt: null };
const data: MarketingData = {
  ads: [ad(1), ad(2, { market: "US" }), ad(3, { messaging: true, market: "other" })],
  adDays: [
    adDay(1, "2026-03-01", { spend: 10 }),
    adDay(1, "2026-03-09", { spend: 200, sales: 10, revenue: 3000, plays: 1000, p100: 20, watched: 5000 }),
    adDay(1, "2026-03-10", { spend: 100, sales: 5, revenue: 1500 }),
    adDay(2, "2026-03-10", { spend: 500, sales: 5, revenue: 1500 }),
  ],
  visits: [
    visit("2026-03-09", "IL", null, [1000, 500, 100, 60, 50]),
    visit("2026-03-09", "US", null, [800, 400, 50, 20, 5]),
    visit("2026-03-10", "IL", null, [100, 50, 0, 0, 0]),
    visit("2026-03-09", "IL", ad(1).id, [300, 100, 30, 20, 10]),
    visit("2026-03-09", "US", ad(3).id, [600, 600, 2, 0, 0]),
  ],
  campaigns: [],
  pictures: [],
  sources: { ads: { from: "2026-03-01", to: "2026-03-10", ...state }, site: { from: "2026-03-09", to: "2026-03-10", ...state } },
};
const filters = (more: Partial<MarketingFilters> = {}): MarketingFilters => ({
  days: { from: "2026-03-09", to: "2026-03-10" }, market: "all", campaignId: null, withMessaging: false, ...more,
});

describe("report", () => {
  it("adds up the chosen days only", () => {
    const { current, ads, timeline } = marketingReport(data, filters());
    expect(current.ads).toMatchObject({ spend: 800, sales: 20, revenue: 6000 });
    expect(costPerSale(current.ads)).toBe(40);
    expect(ads.map((a) => a.id)).toEqual([ad(2).id, ad(1).id]);
    expect(timeline).toEqual({ unit: "day", points: [{ date: "2026-03-09", spend: 200, sales: 10 }, { date: "2026-03-10", spend: 600, sales: 10 }] });
  });

  it("leaves the WhatsApp visits out, until they are asked for", () => {
    expect(marketingReport(data, filters()).current.site).toMatchObject({ visits: 1300, products: 350, carts: 148 });
    expect(marketingReport(data, filters({ withMessaging: true })).current.site).toMatchObject({ visits: 1900, products: 950, carts: 150 });
  });

  it("filters by country, and compares both countries whatever the filter", () => {
    const report = marketingReport(data, filters({ market: "US" }));
    expect(report.current.ads.spend).toBe(500);
    expect(report.current.site).toMatchObject({ visits: 200, orders: 5 });
    expect(report.markets.IL.ads.spend).toBe(300);
    expect(report.campaigns.map((c) => c.market)).toEqual(["US"]);
  });

  it("counts for a campaign the visits that its ads brought", () => {
    const { current } = marketingReport(data, filters({ campaignId: ad(1).campaignId }));
    expect(current.ads.spend).toBe(300);
    expect(current.site).toMatchObject({ visits: 300, orders: 10 });
  });

  it("compares with the days before only where they are known", () => {
    const { previous } = marketingReport(data, filters());
    expect(previous.ads?.spend).toBe(0);
    expect(previous.site).toBeNull();
  });

  it("counts a campaign from its start, whatever the dates", () => {
    const { campaigns } = marketingReport(data, filters({ days: { from: "2026-03-10", to: "2026-03-10" } }));
    expect(campaigns.find((c) => c.id === ad(1).campaignId)).toMatchObject({ first: "2026-03-01", last: "2026-03-10", reach: 10, figures: { spend: 310 } });
  });

  it("groups a long period by week, and loses nothing", () => {
    const { timeline } = marketingReport(data, filters({ days: { from: "2025-10-01", to: "2026-03-10" } }));
    expect(timeline.unit).toBe("week");
    expect(timeline.points.reduce((sum, p) => sum + p.spend, 0)).toBe(810);
  });

  it("ends its periods on the last day known", () => {
    const known = knownDays(data)!;
    expect(known).toEqual({ from: "2026-03-01", to: "2026-03-10" });
    expect(lastDays(known, 7)).toEqual({ from: "2026-03-04", to: "2026-03-10" });
    expect(lastDays(known, 30)).toEqual(known);
    expect(knownDays({ ...data, sources: { ads: null, site: null } })).toBeNull();
  });
});

describe("campaign cards", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const cards = (campaigns: Campaign[], contents: (AdContent | undefined)[], more?: Partial<MarketingFilters>) =>
    marketingReport({ ...data, campaigns, ads: data.ads.map((a, i) => ({ ...a, content: contents[i] })) }, filters(more), now).cards;

  it("puts the running ones first, and says which are over", () => {
    const list = cards([campaign(1, { to: "2026-03-10T10:00:00.000Z" }), campaign(2)], [content(), content()]);
    expect(list.map(({ row, state: is }) => [row.id, is])).toEqual([[ad(2).campaignId, "running"], [ad(1).campaignId, "ended"]]);
    expect(list[1].ads).toMatchObject([{ id: ad(1).id, content: { text: "Text" }, figures: { spend: 310 } }]);
  });

  it("calls a campaign paused when all of its ads are off, as Meta does not", () => {
    expect(cards([campaign(1)], [content({ on: false })])[0].state).toBe("paused");
    expect(cards([campaign(1, { on: false })], [content()])[0].state).toBe("paused");
    expect(cards([campaign(1, { from: "2026-03-12T08:00:00.000Z" })], [content()])[0].state).toBe("planned");
  });

  it("follows the filters", () => {
    const both = [campaign(1), campaign(2)];
    expect(cards(both, [], { market: "US" }).map((c) => c.row.id)).toEqual([ad(2).campaignId]);
    expect(cards(both, [], { campaignId: ad(1).campaignId }).map((c) => c.row.id)).toEqual([ad(1).campaignId]);
  });
});

describe("calendar", () => {
  it("lays a month out from Sunday to Saturday", () => {
    const weeks = weeksOf("2026-02");
    expect(weeks).toHaveLength(4);
    expect([weeks[0][0], weeks[3][6]]).toEqual(["2026-02-01", "2026-02-28"]);
    expect(weeksOf("2026-08")).toHaveLength(6);
    expect(weeksOf("2026-08")[0]).toEqual([null, null, null, null, null, null, "2026-08-01"]);
  });

  it("changes month over a year's end, and knows leap years", () => {
    expect([addMonths("2026-12", 1), addMonths("2026-01", -1), lastDay("2028-02")]).toEqual(["2027-01", "2025-12", "2028-02-29"]);
  });

  it("takes the first day, then the last, then starts again", () => {
    const first = pick({ from: "2026-03-01", to: "2026-03-31" }, "2026-03-10");
    expect(first).toEqual({ from: "2026-03-10", to: null });
    expect(pick(first, "2026-03-12")).toEqual({ from: "2026-03-10", to: "2026-03-12" });
    expect(pick(first, "2026-03-10")).toEqual({ from: "2026-03-10", to: "2026-03-10" });
    expect(pick(first, "2026-03-08")).toEqual({ from: "2026-03-08", to: null });
  });

  it("writes a period with the year once", () => {
    expect(formatPeriod("2026-03-01", "2026-03-09")).toBe("1 mars – 9 mars 2026");
    expect(formatPeriod("2025-12-30", "2026-01-02")).toBe("30 déc. 2025 – 2 janv. 2026");
  });
});

describe("advice", () => {
  const advise = (more?: Partial<MarketingFilters>, from = data) => marketingAdvice(marketingReport(from, filters(more)));
  const find = (id: string, more?: Partial<MarketingFilters>) => advise(more).find((a) => a.id === id);
  const plain = (text = "") => text.replace(/[\u00a0\u202f]/g, " ");

  it("gives the figures it rests on", () => {
    expect(plain(find("drop")?.because)).toBe("57,7 % partent à cette étape : 350 visites y arrivent, 148 continuent.");
    expect(plain(find("market")?.because)).toBe("Une vente y coûte 20 ₪ de publicité, contre 100 ₪ aux États-Unis.");
    expect(plain(find("abroad")?.because)).toContain("10,4 % des paniers américains");
    expect(plain(find("video")?.because)).toBe("Une vidéo est regardée 5 secondes en moyenne, et 2 % des lectures vont jusqu’au bout.");
    expect(find("model")?.title).toContain("Campaign 1");
  });

  it("names a costly ad without a sale, and never one with sales", () => {
    const none = { ...data, adDays: data.adDays.map((d) => (d.adId === ad(2).id ? { ...d, sales: 0 } : d)) };
    expect(marketingAdvice(marketingReport(none, filters())).find((a) => a.id === "no-sale")?.title).toContain("Ad 2");
    expect(find("no-sale")).toBeUndefined();
  });

  it("asks to wait for a campaign of a few days", () => {
    const young = { ...data, adDays: data.adDays.map((d) => (d.adId === ad(2).id ? { ...d, sales: 1 } : d)) };
    expect(plain(advise({}, young).find((a) => a.id === "too-early")?.then)).toContain("à partir du 17 mars 2026");
  });

  it("says nothing without enough figures", () => {
    const few = { ...data, adDays: [adDay(1, "2026-03-01", { spend: 10, sales: 1 })], visits: [visit("2026-03-10", "IL", null, [20, 10, 1, 0, 0])] };
    expect(advise({}, few)).toEqual([]);
  });
});

describe("file of figures", () => {
  const file = (): MarketingFile => ({
    version: 1, readAt: state.readAt, ads: data.ads, adDays: data.adDays, visits: data.visits, campaigns: [], pictures: [],
    spans: { ads: { from: "2026-03-01", to: "2026-03-10" }, site: { from: "2026-03-09", to: "2026-03-10" } },
  });

  it("is read back as it was", () => {
    expect(parseMarketingFile(JSON.parse(JSON.stringify(file())))).toEqual(file());
  });

  const picture = { id: "still-1", type: "image/webp", data: Buffer.from("picture").toString("base64") };
  const full = { ...file(), ads: [ad(1, { content: content({ kind: "carousel", cards: [{ title: "Card", picture: "still-1" }], post: "1_2", site: "https://example.test/" }) }), ad(2), ad(3)], campaigns: [campaign(1)] };

  it("is read without campaigns, as the first files were, and with them", () => {
    const first: Record<string, unknown> = { ...file() };
    delete first.campaigns;
    delete first.pictures;
    expect(parseMarketingFile(first)).toEqual(file());
    const read = parseMarketingFile(JSON.parse(JSON.stringify({ ...full, pictures: [picture] })));
    expect(read).toMatchObject({ ads: full.ads, campaigns: full.campaigns });
    expect(Buffer.from(read!.pictures[0].data).toString()).toBe("picture");
  });

  const withContent = (more: Record<string, unknown>) => ({ ...full, ads: [{ ...ad(1), content: { ...content(), ...more } }, ad(2), ad(3)] });
  it.each<[string, unknown]>([
    ["a link that runs code", withContent({ site: "javascript:alert(1)" })],
    ["a post that is an address", withContent({ post: "https://elsewhere.test" })],
    ["a false Instagram address", withContent({ instagram: "https://www.instagram.com.elsewhere.test/" })],
    ["a picture id that is a path", withContent({ picture: "../1" })],
    ["a picture that is a page", { ...full, pictures: [{ ...picture, type: "text/html" }] }],
    ["an empty picture", { ...full, pictures: [{ ...picture, data: "" }] }],
    ["a campaign without its start", { ...full, campaigns: [{ ...campaign(1), from: "soon" }] }],
    ["a campaign given twice", { ...full, campaigns: [campaign(1), campaign(1)] }],
  ])("is refused with %s", (_, value) => {
    expect(parseMarketingFile(full)).not.toBeNull();
    expect(parseMarketingFile(value)).toBeNull();
  });

  it("keeps nothing it does not know, such as a customer", () => {
    const more = { ...file(), visits: [{ ...data.visits[0], email: "buyer@example.test" }] };
    expect(JSON.stringify(parseMarketingFile(more))).not.toContain("buyer");
  });

  it.each<[string, unknown]>([
    ["nothing", undefined],
    ["a list", []],
    ["another version", { ...file(), version: 2 }],
    ["a negative figure", { ...file(), adDays: [adDay(1, "2026-03-09", { spend: -1 })] }],
    ["a missing figure", { ...file(), adDays: [{ adId: ad(1).id, day: "2026-03-09" }] }],
    ["an unknown ad", { ...file(), adDays: [adDay(7, "2026-03-09")] }],
    ["a day out of its span", { ...file(), adDays: [adDay(1, "2026-04-01")] }],
    ["a day given twice", { ...file(), adDays: [adDay(1, "2026-03-09"), adDay(1, "2026-03-09")] }],
    ["an impossible day", { ...file(), visits: [visit("2026-02-30", "IL", null, [1, 0, 0, 0, 0])] }],
    ["an unknown market", { ...file(), visits: [{ ...data.visits[0], market: "FR" }] }],
    ["a span backwards", { ...file(), spans: { ...file().spans, ads: { from: "2026-03-10", to: "2026-03-01" } } }],
  ])("is refused with %s", (_, value) => {
    expect(parseMarketingFile(value)).toBeNull();
  });

  it("replaces the made-up figures on a developer's machine", async () => {
    const admin = createFakeAdminService(() => new Date("2026-03-11T08:00:00Z"));
    expect((await admin.getMarketing()).sources.ads?.via).toBe("live");
    await admin.importMarketing(file());
    expect(await admin.getMarketing()).toMatchObject({ adDays: data.adDays, sources: { site: { to: "2026-03-10", via: "file" } } });
  });

  it("has made-up figures that give advice", () => {
    const made = fakeMarketing(new Date("2026-03-11T08:00:00Z"));
    expect(marketingAdvice(marketingReport(made, filters({ days: lastDays(knownDays(made)!, 90) }))).length).toBeGreaterThan(3);
  });
});

describe("Meta", () => {
  const answer = (body: unknown, status = 200) => Response.json(body, { status });
  const insight = {
    ad_id: "1", ad_name: "Ad", campaign_id: "2", campaign_name: "Campaign", date_start: "2026-03-09", spend: "12.5", impressions: "400",
    actions: [{ action_type: "link_click", value: "9" }, { action_type: "post_reaction", value: "3" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "2" }, { action_type: "omni_purchase", value: "2" }],
    action_values: [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "600.5" }],
    video_play_actions: [{ action_type: "video_view", value: "100" }],
    video_avg_time_watched_actions: [{ action_type: "video_view", value: "5" }],
  };
  beforeEach(() => {
    vi.stubEnv("META_ADS_TOKEN", "secret-token");
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_123");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("turns one line of its answer into our figures", () => {
    expect(toAdDay(insight)).toMatchObject({ adId: "1", day: "2026-03-09", spend: 12.5, clicks: 9, reactions: 3, sales: 2, revenue: 600.5, plays: 100, p100: 0, watched: 500 });
  });

  it("follows the pages, and never puts the token in the address", async () => {
    const calls: { url: string; auth: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, auth: (init.headers as Record<string, string>).Authorization });
      if (url.includes("breakdowns=country")) return answer({ data: [{ campaign_id: "2", country: "IL", spend: "12" }] });
      if (url.includes("fields=ad_id%2Creach")) return answer({ data: [{ ad_id: "1", reach: "321" }] });
      return url.includes("after=next")
        ? answer({ data: [{ ...insight, date_start: "2026-03-10" }] })
        : answer({ data: [insight], paging: { next: "https://elsewhere.test/?access_token=x", cursors: { after: "next" } } });
    });
    const { ads, days } = await readMeta(metaConfig()!, { from: "2026-03-09", to: "2026-03-10" });
    expect(days.map((d) => d.day)).toEqual(["2026-03-09", "2026-03-10"]);
    expect(ads).toEqual([{ id: "1", name: "Ad", campaignId: "2", campaign: "Campaign", market: "IL", reach: 321, messaging: false }]);
    expect(calls).toHaveLength(4);
    for (const { url, auth } of calls) {
      expect(url).toMatch(/^https:\/\/graph\.facebook\.com\/v26\.0\/act_123\/insights\?/);
      expect(url).not.toContain("secret-token");
      expect(auth).toBe("Bearer secret-token");
    }
  });

  it("throws only a code when it is refused", async () => {
    vi.stubGlobal("fetch", async () => answer({ error: { code: 190, message: "token secret-token expired" } }, 400));
    const error = await readMeta(metaConfig()!, { from: "2026-03-09", to: "2026-03-10" }).catch((e) => e);
    expect(error.code).toBe("META_190");
    expect(String(error)).not.toContain("secret-token");
  });

  it("reads what a campaign is, with the budgets and places of its ad sets", () => {
    const targeting = (more: object) => ({ age_min: 25, age_max: 65, geo_locations: more });
    expect(toCampaign({
      id: "2", name: "Campaign", objective: "OUTCOME_SALES", status: "ACTIVE", created_time: "2026-03-01T10:00:00+0200", start_time: "2026-03-02T10:00:00+0200",
      adsets: { data: [
        { status: "ACTIVE", daily_budget: "4000", targeting: targeting({ countries: ["IL"], cities: [{ name: "Haifa" }] }) },
        { status: "ACTIVE", daily_budget: "2000", targeting: { ...targeting({ custom_locations: [{ address_string: "1 Some St, Springfield, NY, United States" }] }), age_min: 18 } },
        { status: "PAUSED", daily_budget: "9900", targeting: targeting({ countries: ["IL"] }) },
      ] },
    }, "123")).toEqual({
      id: "2", name: "Campaign", account: "123", goal: "OUTCOME_SALES", on: true, from: "2026-03-02T08:00:00.000Z", to: null,
      dailyBudget: 60, totalBudget: null, places: ["Israël", "Haifa", "Springfield, NY"], ages: { min: 18, max: 65 },
    });
  });

  it("finds the words of an ad wherever Meta put them", () => {
    expect(toContent({ id: "3", video_id: "4", thumbnail_url: "https://x.fbcdn.net/a.jpg", object_story_spec: { video_data: { message: "Text", title: "Title", call_to_action: { value: { link: "https://example.test/" } } } } }, true))
      .toMatchObject({ kind: "video", on: true, text: "Text", title: "Title", site: "https://example.test/", picture: "still-3" });
    expect(toContent({ id: "3", object_story_spec: { link_data: { message: "Text", child_attachments: [{ name: "One", image_hash: "h1" }, { name: "Two" }] } } }, false))
      .toMatchObject({ kind: "carousel", on: false, cards: [{ title: "One", picture: "h1" }, { title: "Two", picture: null }] });
    expect(toContent({ id: "3", asset_feed_spec: { bodies: [{ text: "Text" }], titles: [{ text: "Title" }], call_to_action_types: ["SHOP_NOW"] } }, true))
      .toMatchObject({ kind: "image", text: "Text", title: "Title", button: "SHOP_NOW" });
  });

  it("asks for the pictures of the ads, at their own size", async () => {
    const lists: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const { pathname, searchParams } = new URL(url);
      const list = pathname.split("/").at(-1)!;
      lists.push(list);
      if (list === "ads") return answer({ data: [{ id: "1", status: "ACTIVE", creative: { id: "3" } }, { id: "9", creative: { id: "unknown" } }] });
      if (list === "adcreatives") {
        expect(searchParams.get("thumbnail_width")).toBe("480");
        return answer({ data: [{ id: "3", thumbnail_url: "https://x.fbcdn.net/still.jpg", object_story_spec: { link_data: { child_attachments: [{ image_hash: "h1" }, { image_hash: "h1" }] } } }] });
      }
      if (list === "adimages") {
        expect(searchParams.get("hashes")).toBe('["h1"]');
        return answer({ data: [{ hash: "h1", url: "https://x.fbcdn.net/h1.jpg" }] });
      }
      return answer({ data: [] });
    });
    const { contents, pictures } = await readCampaigns(metaConfig()!);
    expect([...contents.keys()]).toEqual(["1"]);
    expect([...pictures]).toEqual([["still-3", "https://x.fbcdn.net/still.jpg"], ["h1", "https://x.fbcdn.net/h1.jpg"]]);
    expect(lists.sort()).toEqual(["adcreatives", "adimages", "ads", "campaigns"]);
  });

  it("fetches pictures from Meta only, and nothing that is not one", async () => {
    const fetched = vi.fn(async () => new Response("bytes", { headers: { "content-type": "image/jpeg" } }));
    vi.stubGlobal("fetch", fetched);
    expect(await fetchPicture("a", "https://scontent.x.fbcdn.net/a.jpg")).toMatchObject({ id: "a", type: "image/jpeg" });
    expect(await fetchPicture("a", "https://fbcdn.net.elsewhere.test/a.jpg")).toBeNull();
    expect(await fetchPicture("a", "http://scontent.x.fbcdn.net/a.jpg")).toBeNull();
    expect(fetched).toHaveBeenCalledOnce();
    vi.stubGlobal("fetch", async () => new Response("<html>", { headers: { "content-type": "text/html" } }));
    expect(await fetchPicture("a", "https://scontent.x.fbcdn.net/a.jpg")).toBeNull();
  });

  it("gives a campaign the country that takes two thirds of its cost", () => {
    const row = (campaign_id: string, country: string, spend: string) => ({ campaign_id, country, spend });
    const markets = marketsOf([row("a", "IL", "70"), row("a", "US", "30"), row("b", "IL", "50"), row("b", "US", "50"), row("c", "US", "9"), row("d", "FR", "9")]);
    expect([...markets]).toEqual([["a", "IL"], ["b", "other"], ["c", "US"], ["d", "other"]]);
  });
});

describe("Wix", () => {
  beforeEach(() => {
    vi.stubEnv("WIX_API_KEY", "secret-key");
    vi.stubEnv("WIX_SITE_ID", "site-1");
  });
  afterEach(() => vi.unstubAllEnvs());

  const row = (at: string, country: string, adId: string, visits: number) => ({
    fields: {
      "traffic.created_timeframe": { timestampValue: at }, "traffic.country_name": { stringValue: country }, "traffic.utm_content": { stringValue: adId },
      "traffic.sessions_count": { numericValue: visits }, "traffic.orders_count": { numericValue: 1 },
    },
  });

  it("starts the day in Jerusalem, in winter and in summer", () => {
    expect(startOfDay("2026-01-10")).toBe("2026-01-09T22:00:00.000Z");
    expect(startOfDay("2026-07-10")).toBe("2026-07-09T21:00:00.000Z");
  });

  it("adds up the countries, and keeps apart the visits that name an ad", () => {
    const rows = [
      row("2026-01-09T22:00:00.000Z", "France", "_", 3),
      row("2026-01-09T22:00:00.000Z", "Canada", "_", 4),
      row("2026-01-09T22:00:00.000Z", "Israel", "123456789012345678", 5),
    ];
    expect(toVisits(rows, false)).toMatchObject([{ day: "2026-01-10", market: "other", adId: null, visits: 7, orders: 2 }, { market: "IL", visits: 5 }]);
    expect(toVisits(rows, true)).toMatchObject([{ market: "IL", adId: "123456789012345678", visits: 5 }]);
  });

  const serve = (results: unknown[]) =>
    vi.stubGlobal("fetch", async (url: string) => Response.json(url.endsWith("/query-data") ? { results } : { semanticModels: [{ id: "m", slug: "conversion-lite" }] }));

  it("reads both tables of a span", async () => {
    serve([row("2026-01-09T22:00:00.000Z", "Israel", "123456789012345678", 5)]);
    expect(await readWix(wixConfig()!, { from: "2026-01-10", to: "2026-01-10" }, "2026-01-11")).toHaveLength(2);
  });

  it("throws rather than store days without their fields", async () => {
    serve([{ fields: { "traffic.country_name": { stringValue: "Israel" } } }]);
    await expect(readWix(wixConfig()!, { from: "2026-01-10", to: "2026-01-10" }, "2026-01-11")).rejects.toMatchObject({ code: "WIX_FIELDS" });
  });
});

it("reads the last week again, or everything the first time, in pieces", () => {
  expect(piecesToRead("2026-03-09", "2026-03-10", 365)).toEqual([{ from: "2026-03-02", to: "2026-03-10" }]);
  expect(piecesToRead(null, "2026-03-10", 60)).toEqual([{ from: "2026-01-10", to: "2026-02-08" }, { from: "2026-02-09", to: "2026-03-10" }]);
  expect(piecesToRead("2026-01-01", "2026-03-10", 60)).toHaveLength(3);
});
