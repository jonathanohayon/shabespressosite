import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/success/route";
import { confirmOrder } from "@/lib/orders/confirm";
import { captureLogs, checkout, create, redirectFor, stubProviders, useFakeEnv } from "../unit/payment/helpers";

let logs: string[];
beforeEach(() => {
  useFakeEnv();
  logs = captureLogs();
});

/** Runs the page's script the way a browser would. */
const visit = async (query: string, headers: Record<string, string> = {}) => {
  const res = await GET(new NextRequest(`https://shop.test/success${query}`, { headers }));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const html = await res.text();
  // The query is never written by the server: it would be changed, or run as code.
  if (query) expect(html).not.toContain(query.slice(1));
  let target = "";
  const location = { search: query, replace: (url: string) => void (target = url) };
  new Function("location", /<script>(.*)<\/script>/.exec(html)![1])(location);
  return target;
};

it.each(["fr", "en", "he"])("sends the buyer of a %s order to that language, with Hyp's query untouched", async (locale) => {
  const calls = stubProviders();
  const { body } = await create(checkout({ locale }));
  const hebrew = "%d7%93%D7%A0%D7%94+%D7%9B%D7%94%D7%9F";
  const query = `${redirectFor(body)}&Fild1=${hebrew}&Fild1=a%20b&empty=&bare&Info=x%2By*'(1)~`;
  const other = locale === "he" ? "fr" : "he";
  const location = await visit(`?${query}`, { cookie: `NEXT_LOCALE=${other}`, "accept-language": other });
  expect(location).toBe(`/${locale}/success?${query}`);

  // What the page then hands to the server is what Hyp signed.
  expect((await confirmOrder(location.split("?")[1])).ok).toBe(true);
  expect(calls.verify[0]).toContain(`Fild1=${hebrew}&Fild1=a%20b&empty=&bare=`);
  expect(logs.join()).not.toContain("Dana");
});

it("falls back to the visitor's own language", async () => {
  expect(await visit("?Order=SBNOPE&CCode=0", { cookie: "NEXT_LOCALE=en" })).toBe("/en/success?Order=SBNOPE&CCode=0");
  expect(await visit("", { "accept-language": "es, he-IL;q=0.9" })).toBe("/he/success");
  expect(await visit("", { cookie: "NEXT_LOCALE=//evil.test" })).toBe("/fr/success");
});

it("still opens the page when the database is down", async () => {
  vi.stubEnv("DATABASE_URL", "");
  expect(await visit("?Order=SB1&Fild1=Dana")).toBe("/fr/success?Order=SB1&Fild1=Dana");
  expect(logs.join()).toContain("language not found");
  expect(logs.join()).not.toMatch(/Dana|SB1/);
});
