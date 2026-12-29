/** Exactly one tax invoice for each order, by Hyp or by Yeshinvoice. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { GET as invoiceRoute } from "@/app/api/admin/orders/[id]/invoice/route";
import { adminService as admin } from "@/lib/admin/service";
import { query } from "@/lib/db";
import { markPaid } from "@/lib/orders/confirm";
import { findOrder } from "@/lib/orders/store";
import { captureLogs, confirm, create, FAKE, redirectFor, stubProviders, useFakeEnv } from "../unit/payment/helpers";

let logs: string[];
beforeEach(async () => {
  session.open = true;
  useFakeEnv();
  vi.stubEnv("HYP_INVOICES", "");
  logs = captureLogs();
  await query("DELETE FROM orders");
  await query("DELETE FROM admin_sign_out");
});

const ID = "400000001";
const switchOn = () => vi.stubEnv("HYP_INVOICES", "on");
const open = (id: string) => invoiceRoute(new NextRequest(`http://shop.test/api/admin/orders/${id}/invoice`), { params: Promise.resolve({ id }) });
async function pay(over: Parameters<typeof stubProviders>[0] = {}) {
  const calls = stubProviders(over);
  const { body: order } = await create();
  const { body } = await confirm(redirectFor(order, { id: ID }));
  return { calls, body, id: order.orderId as string };
}

it("changes nothing until it is switched on", async () => {
  const { calls, id } = await pay();
  expect(calls.sign[0].searchParams.has("SendHesh")).toBe(false);
  expect(calls.invoice).toHaveLength(1);
  expect(calls.hypInvoice).toEqual([]);
  expect((await admin.getOrder(id))?.invoiceDocument).toEqual({ by: "yeshinvoice", number: null, canOpen: false });
  expect((await open(id)).status).toBe(404);
});

it("lets Hyp issue it with the payment, and asks Yeshinvoice for nothing", async () => {
  switchOn();
  const { calls, body, id } = await pay();
  const sent = calls.sign[0].searchParams;
  expect(Object.fromEntries(["SendHesh", "Pritim", "EZ.lang"].map((name) => [name, sent.get(name)]))).toEqual({ SendHesh: "True", Pritim: "True", "EZ.lang": "en" });
  const lines = [...sent.get("heshDesc")!.matchAll(/~(\d+)~(\d+)\]/g)];
  expect(lines.reduce((sum, [, quantity, price]) => sum + Number(quantity) * Number(price), 0)).toBe(Number(sent.get("Amount")));
  expect(calls.invoice).toEqual([]);
  expect(calls.hypInvoice).toEqual([ID]);
  expect(body).toMatchObject({ ok: true, invoice: "sent", email: "sent" });
  expect((await admin.getOrder(id))?.invoiceDocument).toEqual({ by: "hyp", number: null, canOpen: true });

  const res = await open(id);
  expect(res.status).toBe(302);
  const target = res.headers.get("location")!;
  expect(target).toContain(`TransId=${ID}&action=PrintHesh`);
  for (const secret of [FAKE.HYP_KEY, FAKE.HYP_PASSP]) expect(target).not.toContain(secret);
  session.open = false;
  expect((await open(id)).status).toBe(401);
});

it("follows the page the buyer paid on, when the switch moves in between", async () => {
  switchOn();
  let calls = stubProviders();
  const { body: withHyp } = await create();
  vi.stubEnv("HYP_INVOICES", "");
  await confirm(redirectFor(withHyp, { id: ID }));
  expect([calls.invoice.length, calls.hypInvoice.length]).toEqual([0, 1]);

  calls = stubProviders();
  const { body: without } = await create();
  switchOn();
  await confirm(redirectFor(without, { id: "400000002" }));
  expect([calls.invoice.length, calls.hypInvoice.length]).toEqual([1, 0]);
});

it("never issues a second one for a payment recorded by hand", async () => {
  switchOn();
  const calls = stubProviders();
  const { body: order } = await create();
  expect(await admin.recordPayment(order.orderId, { transactionId: ID, sendDocuments: true })).toMatchObject({ ok: true, invoice: "sent" });
  expect(calls.hypInvoice).toEqual([ID]);
  expect(calls.invoice).toEqual([]);
});

it("leaves the ones of PayPal to Yeshinvoice, and keeps their address", async () => {
  switchOn();
  const calls = stubProviders({
    invoice: () => Response.json({ Success: true, ReturnValue: { docNumber: 60123, url: "https://yeshbe.co/xNcd2e", pdfurl: "https://api.yeshinvoice.co.il/download" } }),
  });
  const { body: { orderId } } = await create();
  await markPaid((await findOrder(orderId))!, { with: "paypal", id: "CAPTURE1" });
  expect([calls.invoice.length, calls.hypInvoice.length]).toEqual([1, 0]);
  expect((await admin.getOrder(orderId))?.invoiceDocument).toEqual({ by: "yeshinvoice", number: "60123", canOpen: true });
  expect((await open(orderId)).headers.get("location")).toBe("https://yeshbe.co/xNcd2e");
});

it("keeps no address outside Yeshinvoice", async () => {
  const { id } = await pay({ invoice: () => Response.json({ Success: true, ReturnValue: { url: "https://yeshbe.co.evil.test/x", pdfurl: "http://yeshbe.co/x" } }) });
  expect(await admin.getOrder(id)).toMatchObject({ invoice: "sent", invoiceDocument: { canOpen: false } });
});

it("tells the owner when Hyp has no document, and only looks again", async () => {
  switchOn();
  const { calls, body, id } = await pay({ hypInvoice: () => new Response("<html>no invoice</html>") });
  expect(body).toMatchObject({ ok: true, invoice: "failed", email: "sent" });
  expect(calls.invoice).toEqual([]);
  expect((await admin.listOrders({ needsAttention: true })).orders.map((order) => order.id)).toEqual([id]);
  const later = stubProviders();
  expect(await admin.retry(id, { what: "invoice" })).toEqual({ ok: true, status: "sent" });
  expect([later.invoice.length, later.hypInvoice.length]).toEqual([0, 1]);
});

it("never passes on an answer that holds a key", async () => {
  switchOn();
  const { id } = await pay();
  stubProviders({ hypInvoiceLink: () => new Response(`Masof=1&TransId=${ID}&PassP=${FAKE.HYP_PASSP}&signature=x`) });
  expect((await open(id)).status).toBe(404);
  expect(logs.join("\n")).not.toContain(FAKE.HYP_PASSP);
});
