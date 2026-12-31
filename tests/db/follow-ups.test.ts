import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/unsubscribe/route";
import type { ShopSettings } from "@/lib/admin/types";
import { loadShop, saveSettings } from "@/lib/catalog/store";
import { query } from "@/lib/db";
import { setCancelled } from "@/lib/orders/store";
import { runHourlyJobs } from "@/lib/orders/hourly";
import { isSendingTime } from "@/lib/orders/follow-ups";
import {
  SHOP_EMAIL, captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

let logs: string[];
beforeEach(async () => {
  useFakeEnv();
  logs = captureLogs();
  // A Tuesday, noon in Jerusalem. The database keeps its own clock.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T10:00Z") });
  for (const table of ["orders", "email_opt_outs", "shop_values", "shop_history"]) await query(`DELETE FROM ${table}`);
});
afterEach(() => {
  for (const secret of [...Object.values(customer), SHOP_EMAIL]) expect(logs.join("\n")).not.toContain(secret);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const change = async (over: Partial<ShopSettings>) =>
  expect(await saveSettings({ ...(await loadShop()).settings, ...over })).toEqual([]);
/** Switched on, `ago` in the past. */
async function switchOn(over: Partial<ShopSettings>, ago = "100 days") {
  await change(over);
  await query("UPDATE shop_history SET at = now() - $1::interval WHERE new_value = 'true'", [ago]);
}
async function paid(ago: string, over = {}) {
  const calls = stubProviders();
  const { body } = await create(checkout(over));
  await confirm(redirectFor(body));
  expect(calls.email.length).toBeGreaterThan(0);
  await query("UPDATE orders SET paid_at = now() - $2::interval WHERE id = $1", [body.orderId, ago]);
  return body.orderId as string;
}
async function run(over = {}) {
  const calls = stubProviders(over);
  await runHourlyJobs();
  return calls.email;
}
const linkIn = (html: string) => html.match(/href="([^"]*\/api\/unsubscribe[^"]*)"/)![1].replaceAll("&amp;", "&");

it("sends nothing until switched on", async () => {
  await paid("8 days");
  await paid("22 days");
  expect(await run()).toEqual([]);
  expect((await loadShop()).settings).toMatchObject({ tipsEmail: false, reviewEmail: false });
});

it("sends each e-mail once, 7 and 21 days after the payment", async () => {
  await switchOn({ tipsEmail: true, reviewEmail: true });
  await paid("6 days 23 hours");
  await paid("7 days 1 hour");
  await paid("20 days 23 hours");
  await paid("21 days 1 hour", { locale: "en" });
  await paid("29 days"); // too late for both
  await create(checkout()); // never paid

  const sent = await run();
  expect(sent.map((e) => e.subject)).toEqual([
    "Bien utiliser votre machine Shabespresso",
    "What do you think of your Shabespresso machine?",
  ]);
  for (const { to, replyTo, html, headers } of sent) {
    expect([to, replyTo]).toEqual([customer.email, SHOP_EMAIL]);
    expect(headers).toEqual({
      "List-Unsubscribe": `<${linkIn(html)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  }
  expect(await run()).toEqual([]);
});

it("is not sent for a cancelled order, unless restored", async () => {
  await switchOn({ tipsEmail: true });
  const id = await paid("8 days");
  await setCancelled(id, true);
  expect(await run()).toEqual([]);
  await setCancelled(id, false);
  expect(await run()).toHaveLength(1);
});

it.each(["refund = 'refunded', refund_how = 'cancelled'", "refund = 'unknown'", "email = 'skipped'"])(
  "is not sent when %s",
  async (change) => {
    await switchOn({ tipsEmail: true });
    const id = await paid("8 days");
    await query(`UPDATE orders SET ${change} WHERE id = $1`, [id]);
    expect(await run()).toEqual([]);
  },
);

it("is sent once by several containers", async () => {
  await switchOn({ tipsEmail: true });
  await paid("8 days");
  const calls = stubProviders();
  await Promise.all([runHourlyJobs(), runHourlyJobs(), runHourlyJobs()]);
  expect(calls.email).toHaveLength(1);
});

it("concerns only orders paid since the switch was last turned on", async () => {
  await paid("9 days");
  await switchOn({ tipsEmail: true }, "10 days");
  await change({ tipsEmail: false });
  expect(await run()).toEqual([]);
  await change({ tipsEmail: true }); // now
  expect(await run()).toEqual([]);
  // Another setting saved later changes nothing.
  await query("UPDATE shop_history SET at = now() - interval '9 days 1 hour' WHERE new_value = 'true'");
  await change({ delivery: { israel: 40, international: 80 } });
  expect(await run()).toHaveLength(1);
});

it.each([
  ["refused", () => Response.json({ statusCode: 422, name: "x", message: "no" }, { status: 422 }), 1],
  ["unclear", () => { throw new Error("offline"); }, 0],
])("tries again only after a clear refusal: %s", async (_name, email, retries) => {
  await switchOn({ tipsEmail: true });
  await paid("8 days");
  expect(await run({ email })).toHaveLength(1);
  expect(await run()).toHaveLength(retries);
  expect(await run()).toEqual([]);
});

it("waits for an address that can receive the replies", async () => {
  await switchOn({ reviewEmail: true });
  await paid("22 days");
  await change({ orderCopyEmail: null });
  expect(await run()).toEqual([]);
  await change({ orderCopyEmail: SHOP_EMAIL });
  expect(await run()).toHaveLength(1);
});

it("writes about a machine only to those who bought one", async () => {
  await switchOn({ tipsEmail: true, reviewEmail: true });
  const adapter = { id: "soprano-capsule-adapter", quantity: 1 };
  await paid("8 days", { items: [adapter] });
  await paid("22 days", { items: [adapter] });
  expect(await run()).toEqual([]);
  await paid("8 days", { items: [adapter, { id: "soprano-shabespresso", quantity: 1 }] });
  expect(await run()).toHaveLength(1);
});

it("tells Tsomet's conditions to Baryton buyers only", async () => {
  await switchOn({ tipsEmail: true });
  await paid("8 days");
  await paid("8 days", { locale: "he", items: [{ id: "platinium-shabespresso", quantity: 1 }] });
  const [soprano, baryton] = await run();
  expect(soprano.html).not.toContain("Tsomet");
  expect(soprano.html).toContain("/fr/products/soprano-shabespresso");
  expect(baryton.html).toContain('dir="rtl"');
  expect(baryton.html).toContain("יש למלא את המכונה מכלי שני");
  expect(baryton.html).toContain("/he/products/baryton-shabespresso");
});

it.each([
  ["2026-12-22T06:59Z", false], ["2026-12-22T07:00Z", true], // Tuesday, 9:00
  ["2026-12-24T15:59Z", true], ["2026-12-24T16:00Z", false], // Thursday, 18:00
  ["2026-12-25T10:00Z", false], ["2026-12-26T10:00Z", false], ["2026-12-26T20:00Z", false], // Friday, Shabbat
  ["2026-12-27T10:00Z", true], ["2026-07-01T06:00Z", true], // Sunday; summer time
])("may write at %s: %s", (now, allowed) => expect(isSendingTime(new Date(now))).toBe(allowed));

it("sends nothing on Shabbat, then catches up", async () => {
  await switchOn({ tipsEmail: true });
  await paid("8 days");
  vi.setSystemTime(new Date("2026-12-26T10:00Z"));
  expect(await run()).toEqual([]);
  vi.setSystemTime(new Date("2026-12-27T10:00Z"));
  expect(await run()).toHaveLength(1);
});

it("stops everything for an address, in one click, later orders included", async () => {
  await switchOn({ tipsEmail: true, reviewEmail: true });
  await paid("8 days");
  const [{ html }] = await run();
  const link = linkIn(html);
  const optOuts = () => query("SELECT email FROM email_opt_outs");

  // Mail scanners open links: opening alone changes nothing.
  const opened = await GET(new Request(link));
  expect(await opened.text()).toContain(".submit()");
  expect(await optOuts()).toEqual([]);

  const done = await POST(new Request(link, { method: "POST", body: "List-Unsubscribe=One-Click" }));
  expect(done.status).toBe(200);
  await POST(new Request(link, { method: "POST" }));
  expect(await optOuts()).toEqual([{ email: customer.email }]);

  await paid("8 days", { customer: { ...customer, email: "Dana@Example.test" } });
  await paid("22 days");
  expect(await run()).toEqual([]);
  await paid("8 days", { customer: { ...customer, email: "other@example.test" } });
  expect(await run()).toHaveLength(1);
});

it("answers the same to a link that is not ours", async () => {
  await switchOn({ tipsEmail: true });
  await paid("8 days");
  const link = linkIn((await run())[0].html);
  const answer = async (url: string) => {
    const res = await POST(new Request(url, { method: "POST" }));
    return [res.status, [...res.headers], await res.text()];
  };
  const known = await answer(link);
  for (const token of ["", "x", "' OR 1=1", crypto.randomUUID()]) {
    expect(await answer(link.replace(/t=[^&]*/, `t=${encodeURIComponent(token)}`))).toEqual(known);
  }
  expect(await query("SELECT * FROM email_opt_outs")).toHaveLength(1);
});
