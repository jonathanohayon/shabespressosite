import { createCipheriv, randomBytes } from "node:crypto";
import { brotliCompressSync } from "node:zlib";
import { afterEach, expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import { refreshMarketing } from "@/lib/marketing/refresh";
import { loadShippedFigures } from "@/lib/marketing/shipped";
import { importMarketing, readMarketing, readPicture } from "@/lib/marketing/store";
import { AD_FIGURES, EMPTY_CONTENT, type Ad, type AdDay, type Campaign, type MarketingFile, type VisitDay } from "@/lib/marketing/types";

/* Made-up figures. */
const ad: Ad = { id: "900000000000001", name: "Ad", campaignId: "800000000000001", campaign: "Campaign", market: "IL", reach: 12, messaging: false };
const adDay = (day: string, spend: number): AdDay => ({
  ...(Object.fromEntries(AD_FIGURES.map((key) => [key, 0])) as Omit<AdDay, "adId" | "day">), adId: ad.id, day, spend,
});
const visit = (day: string, adId: string | null, visits: number): VisitDay => ({ day, market: "IL", adId, visits, products: 0, carts: 0, checkouts: 0, orders: 0 });
const file = (more: Partial<MarketingFile> = {}): MarketingFile => ({
  version: 1, readAt: "2026-03-11T08:00:00.000Z", ads: [ad],
  adDays: [adDay("2026-03-09", 1.5), adDay("2026-03-10", 2)],
  visits: [visit("2026-03-10", null, 9), visit("2026-03-10", ad.id, 4)],
  campaigns: [], pictures: [],
  spans: { ads: { from: "2026-03-09", to: "2026-03-10" }, site: { from: "2026-03-10", to: "2026-03-10" } },
  ...more,
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("starts empty", async () => {
  expect(await readMarketing()).toEqual({ ads: [], adDays: [], visits: [], campaigns: [], pictures: [], sources: { ads: null, site: null } });
});

it("gives back a file as it was loaded, twice as well as once", async () => {
  await importMarketing(file());
  await importMarketing(file());
  const { ads, adDays, visits, sources } = await readMarketing();
  expect(ads).toEqual([ad]);
  expect(adDays).toEqual(file().adDays);
  expect(visits).toHaveLength(2);
  expect(visits).toEqual(expect.arrayContaining(file().visits));
  expect(sources.ads).toEqual({ from: "2026-03-09", to: "2026-03-10", readAt: file().readAt, via: "file", failedAt: null });
});

it("replaces the days of a new file, and keeps the others", async () => {
  await importMarketing(file({ adDays: [adDay("2026-03-10", 7)], spans: { ...file().spans, ads: { from: "2026-03-10", to: "2026-03-12" } } }));
  const { adDays, sources } = await readMarketing();
  expect(adDays.map(({ day, spend }) => [day, spend])).toEqual([["2026-03-09", 1.5], ["2026-03-10", 7]]);
  expect(sources.ads).toMatchObject({ from: "2026-03-09", to: "2026-03-12" });
});

it("stores all of a file, or nothing", async () => {
  const before = await readMarketing();
  await expect(importMarketing(file({ adDays: [], visits: [visit("2026-03-10", null, 1), visit("2026-03-10", null, 2)] }))).rejects.toThrow();
  expect(await readMarketing()).toEqual(before);
});

it("touches nothing without the keys, and keeps the figures when Meta refuses", async () => {
  const before = await readMarketing();
  await refreshMarketing();
  expect(await readMarketing()).toEqual(before);

  vi.stubEnv("META_ADS_TOKEN", "secret-token");
  vi.stubEnv("META_AD_ACCOUNT_ID", "123");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => Response.json({ error: { code: 190 } }, { status: 400 }));
  await refreshMarketing();
  const after = await readMarketing();
  expect(after.adDays).toEqual(before.adDays);
  expect(after.sources.ads?.failedAt).not.toBeNull();
  expect(after.sources.site?.failedAt).toBeNull();
  expect(JSON.stringify(log.mock.calls)).toContain("META_190");
  expect(JSON.stringify(log.mock.calls)).not.toContain("secret-token");
});

it("stores what Meta answers, and forgets the failure", async () => {
  vi.stubEnv("META_ADS_TOKEN", "secret-token");
  vi.stubEnv("META_AD_ACCOUNT_ID", "123");
  await query("UPDATE marketing_sources SET last_day = (now() AT TIME ZONE 'Asia/Jerusalem')::date WHERE source = 'ads'");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json({ data: url.includes("time_increment") ? [{ ad_id: "5", ad_name: "New", campaign_id: "6", campaign_name: "C", date_start: today, spend: "3.5" }] : [] }));
  await refreshMarketing();
  const { ads, adDays, sources } = await readMarketing();
  expect(ads.map((a) => a.name).sort()).toEqual(["Ad", "New"]);
  expect(adDays.at(-1)).toMatchObject({ adId: "5", day: today, spend: 3.5 });
  expect(sources.ads).toMatchObject({ via: "live", failedAt: null, to: today });
});

it("loads the shipped figures when they are newer, and only with their key", async () => {
  const key = randomBytes(32);
  const pack = (value: MarketingFile) => async () => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(brotliCompressSync(JSON.stringify(value))), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  };
  const shipped = (readAt: string, spend: number) => pack(file({ readAt, adDays: [adDay("2026-03-10", spend)], spans: { ...file().spans, ads: { from: "2026-03-10", to: "2026-03-10" } } }));
  const spendOf = async () => (await readMarketing()).adDays.find((d) => d.adId === ad.id && d.day === "2026-03-10")?.spend;
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const before = await spendOf();

  await loadShippedFigures(shipped("2099-01-01T00:00:00.000Z", 50));
  expect(await spendOf()).toBe(before);

  vi.stubEnv("MARKETING_FILE_KEY", randomBytes(32).toString("base64url"));
  await loadShippedFigures(shipped("2099-01-01T00:00:00.000Z", 50));
  expect(await spendOf()).toBe(before);
  expect(errors).toHaveBeenCalledOnce();

  vi.stubEnv("MARKETING_FILE_KEY", key.toString("base64url"));
  await loadShippedFigures(shipped("2020-01-01T00:00:00.000Z", 50));
  expect(await spendOf()).toBe(before);

  await loadShippedFigures(shipped("2099-01-01T00:00:00.000Z", 50));
  expect(await spendOf()).toBe(50);
  expect(log).toHaveBeenCalledOnce();
});

it("keeps the campaigns and their pictures, and what Meta leaves out never erases them", async () => {
  const content = { ...EMPTY_CONTENT, on: true, text: "Text", instagram: "https://www.instagram.com/reel/x/", picture: "old" };
  const campaign: Campaign = {
    id: ad.campaignId, name: "Campaign", account: "123", goal: "OUTCOME_SALES", on: true, from: "2026-03-01T08:00:00.000Z", to: null,
    dailyBudget: 30, totalBudget: null, places: ["Israël"], ages: { min: 18, max: 65 },
  };
  const bytes = new Uint8Array([1, 2, 255]);
  await importMarketing(file({ ads: [{ ...ad, content }], campaigns: [campaign], pictures: [{ id: "old", type: "image/png", data: bytes }] }));
  const stored = await readMarketing();
  expect(stored.ads.find((a) => a.id === ad.id)?.content).toEqual(content);
  expect(stored).toMatchObject({ campaigns: [campaign], pictures: ["old"] });
  expect(Buffer.from((await readPicture("old"))!.data)).toEqual(Buffer.from(bytes));
  expect(await readPicture("unknown")).toBeNull();

  // A file without them, then a reading.
  await importMarketing(file());
  vi.stubEnv("META_ADS_TOKEN", "secret-token");
  vi.stubEnv("META_AD_ACCOUNT_ID", "123");
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url.includes("fbcdn.net")) return new Response("new", { headers: { "content-type": "image/jpeg" } });
    if (url.includes("/ads?")) return Response.json({ data: [{ id: ad.id, status: "PAUSED", creative: { id: "3" } }] });
    if (url.includes("/adcreatives?")) return Response.json({ data: [{ id: "3", title: "Title", thumbnail_url: "https://x.fbcdn.net/still.jpg" }] });
    if (url.includes("/campaigns?")) return Response.json({ data: [{ id: ad.campaignId, name: "Renamed", status: "PAUSED", created_time: "2026-03-01T10:00:00+0200" }] });
    return Response.json({ data: [] });
  });
  await refreshMarketing();
  await refreshMarketing();
  const after = await readMarketing();
  expect(after.ads.find((a) => a.id === ad.id)?.content).toEqual({ ...content, on: false, title: "Title", picture: "still-3" });
  expect(after.campaigns).toMatchObject([{ name: "Renamed", on: false }]);
  expect(after.pictures.sort()).toEqual(["old", "still-3"]);
  expect(asked.filter((url) => url.includes("fbcdn.net"))).toHaveLength(1);
});
