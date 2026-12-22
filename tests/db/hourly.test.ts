import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
const listed = (html: string) => html.match(/SB[0-9A-Z]{14}/g) ?? [];

it("lists what is still unconfirmed after 2 hours, from the last 3 days, to the shop only", async () => {
  const calls = stubProviders();
  await order("1 hour");
  await order("4 days");
  const paid = await order("5 hours");
  await confirm(redirectFor(paid));
  const refused = await order("5 hours");
  await confirm(redirectFor(refused, { ccode: "33" }));
  const held = await order("5 hours");
  await confirm(redirectFor(held, { ccode: "700" }));
  const old = await order("2 days", { customer: { ...customer, lastName: "<b>X</b>" } });
  calls.email.length = 0;

  await runHourlyJobs();
  expect(calls.email).toHaveLength(1);
  const [{ to, html }] = calls.email;
  expect(to).toBe(SHOP_EMAIL);
  expect(listed(html)).toEqual([old.orderId, held.orderId]);
  expect(html).toContain(`₪${old.amount}`);
  expect(html).toContain("Dana &lt;b&gt;X&lt;/b&gt;");
  for (const detail of [customer.email, customer.phone, customer.address]) expect(html).not.toContain(detail);
});

it("sends one e-mail a day at most and lists an order once", async () => {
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
  const { orderId } = await order("31 days");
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
