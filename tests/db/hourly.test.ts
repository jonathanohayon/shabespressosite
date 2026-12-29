import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import { runHourlyJobs } from "@/lib/orders/hourly";
import {
  SHOP_EMAIL, captureLogs, checkout, confirm, create, customer, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

let logs: string[];
beforeEach(async () => {
  useFakeEnv();
  logs = captureLogs();
  await query("DELETE FROM orders");
  await query("DELETE FROM unconfirmed_reports");
});
afterEach(() => {
  for (const secret of [...Object.values(customer), SHOP_EMAIL]) expect(logs.join("\n")).not.toContain(secret);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function order(age: string, over = {}) {
  const { body } = await create(checkout(over));
  await query("UPDATE orders SET created_at = now() - $2::interval WHERE id = $1", [body.orderId, age]);
  return body as { orderId: string; amount: number };
}
const nextDay = () => query("UPDATE unconfirmed_reports SET day = day - 1");
const listed = (html: string) => html.match(/(?<=>)SB[0-9A-Z]{14}(?=<)/g) ?? [];

it("lists what is still unconfirmed after 2 hours, for 60 days, to the shop only", async () => {
  const calls = stubProviders();
  await order("1 hour");
  await order("61 days");
  const paid = await order("5 hours");
  await confirm(redirectFor(paid));
  const refused = await order("5 hours");
  await confirm(redirectFor(refused, { ccode: "33" }));
  const held = await order("5 hours");
  await confirm(redirectFor(held, { ccode: "700" }));
  const old = await order("59 days", { customer: { ...customer, lastName: "<b>X</b>" } });
  calls.email.length = 0;

  await runHourlyJobs();
  expect(calls.email).toHaveLength(1);
  const [{ to, html }] = calls.email;
  expect(to).toBe(SHOP_EMAIL);
  expect(listed(html)).toEqual([old.orderId, held.orderId]);
  expect(html).toContain(`/admin/commandes/${old.orderId}"`);
  expect(html).toContain(`₪${old.amount}`);
  expect(html).toContain("Dana &lt;b&gt;X&lt;/b&gt;");
  for (const detail of [customer.email, customer.phone, customer.address]) expect(html).not.toContain(detail);
  expect(html).toContain("« Enregistrer le paiement »");
  expect(html).not.toContain("effac"); // nothing is erased while it is switched off
  expect(logs.join()).toMatch(/list of unconfirmed orders sent.*2/);
});

it("sends one e-mail a day at most, and nothing without news", async () => {
  const calls = stubProviders();
  const first = await order("3 hours");
  await Promise.all([runHourlyJobs(), runHourlyJobs(), runHourlyJobs()]);
  expect(calls.email.map((e) => listed(e.html))).toEqual([[first.orderId]]);

  const second = await order("3 hours");
  await runHourlyJobs();
  expect(calls.email).toHaveLength(1);

  await nextDay();
  await runHourlyJobs();
  expect(calls.email.map((e) => listed(e.html))).toEqual([[first.orderId], [second.orderId]]);

  await nextDay();
  await query("DELETE FROM unconfirmed_reports");
  await runHourlyJobs();
  expect(calls.email).toHaveLength(2); // nothing to say, nothing sent
  expect(await query("SELECT * FROM unconfirmed_reports")).toEqual([]);
});

it("reminds the shop once, the day after, of an order nobody has settled", async () => {
  const calls = stubProviders();
  const [open, paid] = [await order("3 hours"), await order("3 hours")];
  const aDayLater = async () => {
    await nextDay();
    await query("UPDATE orders SET reported_at = reported_at - interval '24 hours'");
    calls.email.length = 0;
    await runHourlyJobs();
    return calls.email.map((e) => listed(e.html));
  };
  await runHourlyJobs();
  expect(calls.email[0].html).not.toContain(">Rappel<");
  await confirm(redirectFor(paid));
  const fresh = await order("3 hours");
  expect(await aDayLater()).toEqual([[fresh.orderId, open.orderId]]);
  expect(calls.email[0].html.match(/>Rappel</g)).toHaveLength(1);
  expect(await aDayLater()).toEqual([[fresh.orderId]]);
  expect(await aDayLater()).toEqual([]);
});

it.each([
  ["refused", () => Response.json({ statusCode: 422, name: "x", message: "no" }, { status: 422 })],
  ["down", () => { throw new Error("offline"); }],
])("tries again an hour later, with the same key, when Resend is %s", async (_name, email) => {
  const { orderId } = await (stubProviders(), order("3 hours"));
  const failing = stubProviders({ email });
  await runHourlyJobs();
  expect(logs.join()).toContain("next try in an hour");
  const calls = stubProviders();
  await runHourlyJobs();
  expect(listed(calls.email[0].html)).toEqual([orderId]);
  expect(calls.email[0].key).toBe(failing.email[0].key);
});

it("keeps the orders for later when the shop has no address", async () => {
  const calls = stubProviders();
  await order("3 hours");
  vi.stubEnv("ORDER_COPY_EMAIL", "");
  await runHourlyJobs();
  expect(calls.email).toEqual([]);
  vi.stubEnv("ORDER_COPY_EMAIL", SHOP_EMAIL);
  await runHourlyJobs();
  expect(calls.email).toHaveLength(1);
});

it("deletes unpaid customers only when switched on", async () => {
  stubProviders();
  const { orderId } = await order("61 days");
  const stored = async () => (await query("SELECT customer FROM orders WHERE id = $1", [orderId]))[0].customer;
  for (const value of ["", "off", "true"]) {
    vi.stubEnv("DELETE_UNPAID_CUSTOMERS", value);
    await runHourlyJobs();
    expect(await stored()).not.toBeNull();
  }
  vi.stubEnv("DELETE_UNPAID_CUSTOMERS", "on");
  await runHourlyJobs();
  expect(await stored()).toBeNull();
});

describe("switched on, the customer of an unpaid order", () => {
  const day = (hours: number) =>
    new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Asia/Jerusalem" }).format(Date.now() + hours * 3_600_000);
  const kept = async (id: string) => (await query("SELECT customer FROM orders WHERE id = $1", [id]))[0].customer !== null;
  const reported = (id: string, age: string) =>
    query("UPDATE orders SET reported_at = now() - $2::interval WHERE id = $1", [id, age]);
  beforeEach(() => vi.stubEnv("DELETE_UNPAID_CUSTOMERS", "on"));

  it("is kept 30 days, and 7 more after the shop was told", async () => {
    const calls = stubProviders();
    const recent = await order("29 days");
    await reported(recent.orderId, "28 days");
    const due = await order("31 days");
    await reported(due.orderId, "8 days");
    const justTold = await order("31 days");
    await reported(justTold.orderId, "6 days");
    const refused = await order("31 days");
    await confirm(redirectFor(refused, { ccode: "33" }));
    const paid = await order("31 days");
    await confirm(redirectFor(paid));
    const fresh = await order("3 hours");
    const late = await order("40 days");
    calls.email.length = 0;

    await runHourlyJobs();
    expect(listed(calls.email[0].html)).toEqual([late.orderId, fresh.orderId]);
    // The dates in the e-mail are the ones that count, also for a late list.
    const [lateRow, freshRow] = calls.email[0].html.split("<tr>").slice(-2);
    expect(lateRow).toContain(day(7 * 24));
    expect(freshRow).toContain(day(30 * 24 - 3));
    for (const { orderId } of [recent, justTold, paid, fresh, late]) expect(await kept(orderId)).toBe(true);
    for (const { orderId } of [due, refused]) expect(await kept(orderId)).toBe(false);
    expect(logs.join()).not.toContain("never listed");
  });

  it("is kept while the list cannot be sent, but never over 60 days", async () => {
    stubProviders();
    const waiting = await order("59 days");
    const last = await order("61 days");
    const toldLate = await order("61 days");
    await reported(toldLate.orderId, "2 days");
    vi.stubEnv("ORDER_COPY_EMAIL", "");
    await runHourlyJobs();
    expect(await kept(waiting.orderId)).toBe(true);
    for (const { orderId } of [last, toldLate]) expect(await kept(orderId)).toBe(false);
    expect(logs.join()).toMatch(/never listed to the shop.*1/);
    const [row] = await query("SELECT status, total_agorot, items FROM orders WHERE id = $1", [last.orderId]);
    expect(row).toMatchObject({ status: "created", total_agorot: last.amount * 100, items: expect.any(Array) });
  });
});
