import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { PUT as putProduct } from "@/app/api/admin/products/[id]/route";
import { PUT as putSettings } from "@/app/api/admin/settings/route";
import { GET as getCatalog } from "@/app/api/catalog/route";
import { GET as getHealth } from "@/app/api/health/route";
import { adminService as admin } from "@/lib/admin/service";
import { createFakeAdminService } from "@/lib/admin/fake";
import type { ShopSettings } from "@/lib/admin/types";
import { NO_PICKUP_DETAILS } from "@/lib/catalog/base";
import { NO_OVERRIDE } from "@/lib/catalog/pricing";
import { query } from "@/lib/db";
import { products } from "@/lib/products";
import {
  SHOP_EMAIL, captureLogs, checkout, confirm, create, redirectFor, stubProviders, useFakeEnv,
} from "../unit/payment/helpers";

const [soprano, tenor] = products;
let logs: string[];

beforeEach(async () => {
  session.open = true;
  revalidatePath.mockClear();
  useFakeEnv();
  logs = captureLogs();
  await query("DELETE FROM shop_values");
  await query("DELETE FROM shop_history");
});

const put = (body: unknown) =>
  new NextRequest("https://shop.test/x", {
    method: "PUT",
    headers: { origin: "https://shop.test", host: "shop.test" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
async function saveProduct(id: string, body: unknown) {
  const res = await putProduct(put(body), { params: Promise.resolve({ id }) });
  return { status: res.status, body: await res.json() };
}
async function saveSettings(body: unknown) {
  const res = await putSettings(put(body), undefined);
  return { status: res.status, body: await res.json() };
}
const shown = async () => (await getCatalog()).json();
const in3 = (text: string) => ({ fr: `${text} FR`, en: `${text} EN`, he: `${text} HE` });
const details = {
  address: in3("1 Sample <Street>"),
  hours: in3("Mon 9-19\nFri 9-13"),
  instructions: in3("Please ring 10:00 – 12:00."),
  phone: "+972 50-000-0000",
  contact: "Sample",
};
const city = (id: string) => ({ id, name: in3(id), active: true, ...NO_PICKUP_DETAILS });

it("starts with the values in the code", async () => {
  const fake = createFakeAdminService();
  expect(await admin.listProducts()).toEqual(await fake.listProducts());
  expect(await admin.getSettings()).toEqual({ ...(await fake.getSettings()), orderCopyEmail: SHOP_EMAIL });
  expect(await admin.listAudit()).toEqual([]);
});

describe("prices", () => {
  const sale = { price: 250, startsOn: null, endsOn: null };

  it("a saved price reaches the shop, the checkout and the history", async () => {
    const calls = stubProviders();
    const override = { price: 300, sale, available: true };
    const saved = await saveProduct(soprano.id, { ...override, extra: "dropped" });
    expect(saved).toMatchObject({ status: 200, body: { ok: true, value: { override, current: { price: 250, originalPrice: 300 } } } });
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]", "layout");
    expect((await shown()).products[0]).toMatchObject({ price: 250, regularPrice: 300, originalPrice: 300, sale });

    const pickup = checkout({ shipping: { method: "pickup", city: "Ashdod" } });
    expect((await create(pickup)).body.amount).toBe(500);
    expect(calls.sign[0].searchParams.get("Amount")).toBe("500.00");

    expect(await admin.listAudit()).toMatchObject([
      { subject: `product:${soprano.id}`, field: "sale", oldValue: null, newValue: sale },
      { subject: `product:${soprano.id}`, field: "price", oldValue: null, newValue: 300 },
    ]);
  });

  it("gives the form back exactly what it saved, and does not log a save without a change", async () => {
    const override = { price: 300, sale: { price: 250, startsOn: "2026-12-01", endsOn: "2027-01-31" }, available: false, deliveryAbroad: null, deliveryAbroadUsd: null, customs: false };
    await saveProduct(soprano.id, override);
    const [product] = await admin.listProducts();
    // The form compares JSON text, so the key order counts.
    expect(JSON.stringify(product.override)).toBe(JSON.stringify(override));
    expect(await admin.listAudit()).toHaveLength(3);
    await saveProduct(soprano.id, override);
    expect(await admin.listAudit()).toHaveLength(3);
  });

  it.each<[string, unknown, number, unknown]>([
    ["a price of 0", { ...NO_OVERRIDE, price: 0 }, 400, ["invalid_price"]],
    ["a price as text", { ...NO_OVERRIDE, price: "300" }, 400, ["invalid_price"]],
    ["agorot", { ...NO_OVERRIDE, price: 299.9 }, 400, ["invalid_price"]],
    ["a negative delivery fee", { ...NO_OVERRIDE, deliveryAbroad: -1 }, 400, ["invalid_delivery_abroad"]],
    ["a delivery fee as text", { ...NO_OVERRIDE, deliveryAbroad: "" }, 400, ["invalid_delivery_abroad"]],
    ["no price", { sale: null, available: true }, 400, ["invalid_price"]],
    ["a sale above the price", { ...NO_OVERRIDE, sale: { ...sale, price: 295 } }, 400, ["sale_not_below_price"]],
    ["an empty sale price", { ...NO_OVERRIDE, sale: { ...sale, price: null } }, 400, ["invalid_sale_price"]],
    ["dates in the wrong order", { ...NO_OVERRIDE, sale: { ...sale, startsOn: "2027-01-02", endsOn: "2027-01-01" } }, 400, ["invalid_sale_dates"]],
    ["a date that is not one", { ...NO_OVERRIDE, sale: { ...sale, endsOn: "" } }, 400, ["invalid_sale_dates"]],
  ])("refuses %s and saves nothing", async (_name, body, status, errors) => {
    expect(await saveProduct(soprano.id, body)).toEqual({ status, body: { ok: false, errors } });
    expect(await admin.listAudit()).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the delivery fee abroad of a machine until the owner changes it", async () => {
    const baryton = products[2];
    const fee = async () => (await shown()).products[2].deliveryAbroad;
    const before = { price: 2000, sale: null, available: true };
    expect(await fee()).toBe(346); // $99
    // Saved before the field existed.
    await query("INSERT INTO shop_values VALUES ($1, $2)", [`product:${baryton.id}`, JSON.stringify(before)]);
    expect(await fee()).toBe(346);
    for (const deliveryAbroad of [650, null, 0]) {
      expect((await saveProduct(baryton.id, { ...before, deliveryAbroad, deliveryAbroadUsd: null })).status).toBe(200);
      expect(await fee()).toBe(deliveryAbroad);
      // A page opened before the update does not send it.
      expect((await saveProduct(baryton.id, { ...before, price: 2100 })).status).toBe(200);
      expect(await fee()).toBe(deliveryAbroad);
    }
    const fields = (await admin.listAudit()).filter((line) => line.field === "deliveryAbroad");
    expect(fields.map((line) => [line.oldValue, line.newValue])).toEqual([[null, 0], [650, null], [500, 650]]);
  });

  it("turns a fee in dollars into shekels at the last rate", async () => {
    const baryton = products[2];
    const now = async () => (await shown()).products[2];
    const saved = { price: 2000, sale: null, available: true, deliveryAbroad: 500, deliveryAbroadUsd: 99, customs: true };
    expect((await saveProduct(baryton.id, saved)).status).toBe(200);
    const kept = await query("SELECT * FROM exchange_rates WHERE currency = 'USD'");
    await query("DELETE FROM exchange_rates WHERE currency = 'USD'");
    expect(await now()).toMatchObject({ deliveryAbroad: 346, customs: true });
    await query("INSERT INTO exchange_rates (currency, rate, published_at) VALUES ('USD', 33270, now())");
    expect((await now()).deliveryAbroad).toBe(329);
    expect((await saveProduct(baryton.id, { ...saved, deliveryAbroadUsd: null, customs: false })).status).toBe(200);
    expect(await now()).toMatchObject({ deliveryAbroad: 500, customs: false });
    expect((await saveProduct(baryton.id, { ...saved, deliveryAbroadUsd: -1 })).status).toBe(400);
    await query("DELETE FROM exchange_rates WHERE currency = 'USD'");
    if (kept.length) throw new Error("this test expects no rate to begin with");
  });

  it("keeps the customs table, charges it, and stores its part of the order", async () => {
    const before = await admin.getSettings();
    const customs = [{ country: "US", duty: 10, vat: 0 }];
    for (const bad of [[{ country: "US", duty: 101, vat: 0 }], [...customs, ...customs], "x", [null]]) {
      expect(await saveSettings({ ...before, customs: bad })).toMatchObject({ status: 400 });
    }
    expect((await saveSettings({ ...before, customs })).status).toBe(200);
    // A page opened before the update does not send it.
    expect((await saveSettings({ ...before, customs: undefined })).status).toBe(200);
    expect((await admin.getSettings()).customs).toEqual(customs);
    expect((await shown()).customs).toEqual(customs);
    stubProviders();
    const { status, body } = await create(checkout({
      items: [{ id: products[2].id, quantity: 1 }], shipping: { method: "home", country: "US" },
      customer: { ...checkout().customer, zip: "10001", country: "US" },
    }));
    expect(status).toBe(200);
    const [row] = await query<{ id: string; customs_agorot: number; shipping_agorot: number }>(
      "SELECT id, customs_agorot, shipping_agorot FROM orders ORDER BY created_at DESC LIMIT 1",
    );
    const fee = (await shown()).products[2].deliveryAbroad;
    const due = Math.ceil((1920 + fee) / 10);
    expect(row).toMatchObject({ customs_agorot: due * 100, shipping_agorot: (fee + due) * 100 });
    expect(body.amount).toBe(1920 + fee + due);
    expect(await admin.getOrder(row.id)).toMatchObject({ customs: due, shippingCost: fee + due });
  });

  it("refuses an unknown machine, another shape, and anyone signed out", async () => {
    expect(await saveProduct("nope", NO_OVERRIDE)).toEqual({ status: 404, body: { ok: false, errors: ["unknown_product"] } });
    for (const body of ["not json", [], { price: 1 }, { ...NO_OVERRIDE, sale: 5 }, { ...NO_OVERRIDE, available: "yes" }]) {
      expect(await saveProduct(soprano.id, body)).toEqual({ status: 400, body: { error: "invalid_request" } });
    }
    session.open = false;
    expect((await saveProduct(soprano.id, NO_OVERRIDE)).status).toBe(401);
    expect((await saveSettings({})).status).toBe(401);
    expect(await query("SELECT * FROM shop_values")).toEqual([]);
  });

  it("never shows a sale to come, and stops selling what is off sale", async () => {
    stubProviders();
    const future = { price: 200, startsOn: "2099-01-01", endsOn: null };
    await saveProduct(soprano.id, { ...NO_OVERRIDE, sale: future });
    await saveProduct(tenor.id, { ...NO_OVERRIDE, available: false });
    const catalog = await shown();
    expect(catalog.products[0]).toMatchObject({ price: 295, sale: null });
    expect(JSON.stringify(catalog)).not.toContain("2099");
    expect(catalog.products[1].available).toBe(false);
    expect(await create(checkout({ items: [{ id: tenor.id, quantity: 1 }] }))).toEqual({
      status: 409, body: { error: "unavailable", productIds: [tenor.id] },
    });
  });

  it("stops a buyer who saw another total, before any link or order", async () => {
    const calls = stubProviders();
    await query("DELETE FROM orders");
    await saveProduct(soprano.id, { ...NO_OVERRIDE, price: 400 });
    expect(await create({ ...checkout(), expectedTotal: 625 })).toEqual({
      status: 409, body: { error: "price_changed", amount: 835 },
    });
    expect(calls.sign).toEqual([]);
    expect(await query("SELECT id FROM orders")).toEqual([]);
    expect((await create({ ...checkout(), expectedTotal: 835 })).status).toBe(200);
  });

  it("keeps the price of a link already given", async () => {
    stubProviders();
    const { body: order } = await create();
    await saveProduct(soprano.id, { ...NO_OVERRIDE, price: 999 });
    expect((await confirm(redirectFor(order))).body.ok).toBe(true);
  });

  it("records every one of several saves at once", async () => {
    const prices = [301, 302, 303, 304, 305];
    await Promise.all(prices.map((price) => saveProduct(soprano.id, { ...NO_OVERRIDE, price })));
    const history = (await admin.listAudit()).reverse();
    expect(history).toHaveLength(5);
    history.forEach((entry, i) => expect(entry.oldValue).toBe(i ? history[i - 1].newValue : null));
    expect((await admin.listProducts())[0].override.price).toBe(history[4].newValue);
  });
});

describe("settings", () => {
  const change = async (over: Partial<ShopSettings>) => saveSettings({ ...(await admin.getSettings()), ...over });

  it("reach the shop, the checkout, the e-mails and the success page", async () => {
    const calls = stubProviders();
    const { pickupPoints } = await admin.getSettings();
    const text = { fr: "Bonjour", en: "Hello", he: "שלום" };
    const saved = await change({
      delivery: { israel: 0, international: 120 },
      pickupPoints: [{ ...pickupPoints[0], active: false }, ...pickupPoints.slice(1), city("Haifa")],
      orderCopyEmail: "new-copy@example.test",
      banner: { enabled: true, text },
    });
    expect(saved.status).toBe(200);
    const catalog = await shown();
    expect(catalog).toMatchObject({ delivery: { israel: 0, international: 120 }, banner: text });
    expect(catalog.pickupPoints.map((p: { id: string }) => p.id)).toEqual(["Ashdod", "Netanya", "Haifa"]);
    expect(JSON.stringify(catalog)).not.toContain("new-copy");

    expect((await create()).body.shippingCost).toBe(0);
    expect(await create(checkout({ shipping: { method: "pickup", city: "Jerusalem" } }))).toEqual({
      status: 400, body: { error: "invalid_shipping" },
    });
    const { body: order } = await create(checkout({ locale: "he", shipping: { method: "pickup", city: "Haifa" } }));
    expect((await confirm(redirectFor(order))).body.pickupCity).toBe("Haifa HE");
    expect(calls.email.map((e) => e.to)).toContain("new-copy@example.test");
    for (const { html } of calls.email) expect(html).toContain("Haifa HE");
    expect((await admin.getOrder(order.orderId))!.pickupCity).toBe("Haifa");
  });

  it("tell the buyer where to go, in the shop's own words", async () => {
    const calls = stubProviders();
    const order = async (locale: string, id: string) => {
      calls.email.length = 0;
      const { body } = await create(checkout({ locale, shipping: { method: "pickup", city: id } }));
      await confirm(redirectFor(body));
      return calls.email[0].html;
    };
    const { pickupPoints } = await admin.getSettings();
    await change({ pickupPoints: [...pickupPoints, { ...city("Full"), ...details }, city("Bare")] });
    expect((await shown()).pickupPoints[3]).toEqual({ id: "Full", name: in3("Full"), ...details });

    const full = await order("en", "Full");
    for (const text of ["1 Sample &lt;Street&gt; EN", 'Mon <span dir="ltr">9-19</span><br>Fri <span dir="ltr">9-13</span> EN', 'Please ring <span dir="ltr">10:00 – 12:00</span>. EN', "Sample · ", 'href="tel:+972500000000"']) {
      expect(full).toContain(text);
    }
    expect(full).not.toContain("We will contact you");
    expect(await order("he", "Full")).toContain('<a dir="ltr" href="tel:');

    const bare = await order("en", "Bare");
    expect(bare).toContain("We will contact you to schedule pickup at Bare EN.");
    for (const label of ["Address", "Opening hours", "Contact<"]) expect(bare).not.toContain(label);
  });

  it("fit in one save, all 50 cities filled in to the limit", async () => {
    const long = { fr: "é".repeat(500), en: "e".repeat(500), he: "\n".repeat(498) + "אא" };
    const before = await admin.getSettings();
    const full = Array.from({ length: 47 }, (_, i) => ({ ...city(`C${i}`), address: long, hours: in3("9"), instructions: long, active: false }));
    const next = { ...before, pickupPoints: [...before.pickupPoints, ...full] };
    expect(JSON.stringify(next).length).toBeGreaterThan(50_000);
    expect((await saveSettings(next)).status).toBe(200);
  });

  it("allow a name again when only one of the two cities is offered", async () => {
    const before = await admin.getSettings();
    const next = { ...before, pickupPoints: [...before.pickupPoints, { ...before.pickupPoints[0], id: "X", active: false }] };
    expect((await saveSettings(next)).status).toBe(200);
  });

  it("read cities saved before the details existed", async () => {
    const settings = await admin.getSettings();
    const old = settings.pickupPoints.map(({ id, name, active }) => ({ id, name, active }));
    await query("INSERT INTO shop_values VALUES ('settings', $1)", [JSON.stringify({ ...settings, pickupPoints: old })]);
    expect(await admin.getSettings()).toEqual(settings);
  });

  it("no copy is sent when the address is emptied", async () => {
    const calls = stubProviders();
    await change({ orderCopyEmail: null });
    const { body: order } = await create();
    expect((await confirm(redirectFor(order))).body).toMatchObject({ ok: true, email: "sent" });
    expect(calls.email).toHaveLength(1);
  });

  it.each<[string, (s: ShopSettings) => unknown, string]>([
    ["a negative fee", (s) => ({ ...s, delivery: { israel: -1, international: 75 } }), "invalid_delivery_fee"],
    ["an empty fee", (s) => ({ ...s, delivery: { israel: null, international: 75 } }), "invalid_delivery_fee"],
    ["a city without its Hebrew name", (s) => ({ ...s, pickupPoints: [...s.pickupPoints, { ...city("X"), name: { fr: "X", en: "X", he: " " } }] }), "invalid_pickup_point"],
    ["the same city twice", (s) => ({ ...s, pickupPoints: [...s.pickupPoints, city("Ashdod")] }), "invalid_pickup_point"],
    ["two offered cities with the same name in one language", (s) => ({ ...s, pickupPoints: [...s.pickupPoints, { ...city("X"), name: { ...in3("X"), en: " ashdod " }, active: true }] }), "invalid_pickup_point"],
    ["a removed city", (s) => ({ ...s, pickupPoints: s.pickupPoints.slice(1) }), "invalid_pickup_point"],
    ["an address in one language", (s) => ({ ...s, pickupPoints: [...s.pickupPoints, { ...city("X"), address: { fr: "a", en: "", he: "" } }] }), "invalid_pickup_point"],
    ["a phone that is not one", (s) => ({ ...s, pickupPoints: [...s.pickupPoints, { ...city("X"), phone: "ask me" }] }), "invalid_pickup_point"],
    ["a wrong address", (s) => ({ ...s, orderCopyEmail: "a@b.c, d@e.f" }), "invalid_order_copy_email"],
    ["a banner in two languages", (s) => ({ ...s, banner: { enabled: true, text: { fr: "a", en: "b", he: "" } } }), "invalid_banner"],
  ])("refuse %s", async (_name, edit, error) => {
    const before = await admin.getSettings();
    expect(await saveSettings(edit(before))).toEqual({ status: 400, body: { ok: false, errors: [error] } });
    expect(await admin.getSettings()).toEqual(before);
    expect(await admin.listAudit()).toEqual([]);
  });

  it("refuse another shape", async () => {
    const good = await admin.getSettings();
    for (const body of ["x", null, {}, { ...good, pickupPoints: {} }, { ...good, pickupPoints: [null] }, { ...good, banner: null }]) {
      expect(await saveSettings(body)).toEqual({ status: 400, body: { error: "invalid_request" } });
    }
  });
});

it("with the database down, shows the prices in the code and closes the checkout", async () => {
  const calls = stubProviders();
  await saveProduct(soprano.id, { ...NO_OVERRIDE, price: 400 });
  const good = process.env.DATABASE_URL;
  expect(await (await getHealth()).json()).toEqual({ ok: true, db: "up" });
  revalidatePath.mockClear();

  vi.stubEnv("DATABASE_URL", "postgresql://test@/nope?host=/tmp/no-such-dir");
  expect((await shown()).products[0].price).toBe(295);
  expect(await create()).toEqual({ status: 502, body: { error: "payment_unavailable" } });
  expect(calls.sign).toEqual([]);
  expect((await saveProduct(soprano.id, NO_OVERRIDE)).status).toBe(503);
  expect(await (await getHealth()).json()).toEqual({ ok: true, db: "down" });
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(logs.join()).not.toContain("no-such-dir");

  vi.stubEnv("DATABASE_URL", good);
  await getHealth();
  await getHealth();
  expect(revalidatePath).toHaveBeenCalledTimes(1); // pages rendered during the outage are renewed
  expect((await shown()).products[0].price).toBe(400);
});
