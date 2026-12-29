import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ open: true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/admin/session", async (load) => ({
  ...(await load<typeof import("@/lib/admin/session")>()),
  readSession: () => (session.open ? { openedAt: Date.now(), expiresAt: Date.now() + 1000 } : null),
}));

import { DELETE, PUT } from "@/app/api/admin/coupons/[id]/route";
import { POST as setActive } from "@/app/api/admin/coupons/[id]/active/route";
import { POST as create } from "@/app/api/admin/coupons/route";
import { createFakeAdminService } from "@/lib/admin/fake";
import { adminService as admin } from "@/lib/admin/service";
import type { CouponInput } from "@/lib/coupons/types";
import { query } from "@/lib/db";
import { products } from "@/lib/products";

const coupon = (over: object = {}): CouponInput => ({
  code: "SAMPLE10", name: "Ten off", type: "percent", value: 10, freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false,
  startsOn: "2026-12-01", endsOn: null, maxUses: null, oncePerCustomer: false, ...over,
});
const request = (method: string, body?: unknown, origin = "https://shop.test") =>
  new NextRequest("https://shop.test/x", { method, headers: { origin, host: "shop.test" }, body: body === undefined ? undefined : JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const answer = async (res: Response) => ({ status: res.status, body: res.status === 204 ? null : await res.json() });
const add = async (over: object = {}) => answer(await create(request("POST", coupon(over)), undefined));
const edit = async (id: string, over: object = {}) => answer(await PUT(request("PUT", coupon(over)), context(id)));
const remove = async (id: string) => answer(await DELETE(request("DELETE"), context(id)));
const active = async (id: string, value: unknown) => answer(await setActive(request("POST", { active: value }), context(id)));

let orders = 0;
const order = (couponId: string, set = "status = 'paid', paid_at = now()") => {
  const id = `SBCOUPON${++orders}`;
  return query(
    `INSERT INTO orders (id, attempt_id, locale, method, country, items, subtotal_agorot, shipping_agorot, discount_agorot, total_agorot, coupon_id, coupon)
     VALUES ($1, $1, 'fr', 'pickup', 'IL', '[]', 10000, 0, 1000, 9000, $2, '{}')`,
    [id, couponId],
  ).then(() => query(`UPDATE orders SET ${set} WHERE id = $1`, [id]));
};

beforeEach(async () => {
  session.open = true;
  await query("DELETE FROM orders");
  await query("DELETE FROM coupons");
  await query("DELETE FROM shop_history");
});

it("creates, changes, switches off and deletes, with the history", async () => {
  const { status, body } = await add({ extra: "dropped" });
  expect(status).toBe(200);
  const { id } = body.value;
  expect(body.value).toEqual({ id, ...coupon(), active: true, uses: 0 });
  expect(await admin.listCoupons()).toEqual([body.value]);

  expect((await edit(id, { value: 20, maxUses: 5 })).body.value).toMatchObject({ id, value: 20, maxUses: 5 });
  expect((await edit(id, { value: 20, maxUses: 5 })).status).toBe(200);
  expect((await active(id, false)).body.value).toMatchObject({ active: false, value: 20 });
  expect((await active(id, false)).status).toBe(200);
  // A change does not switch it on again.
  expect((await edit(id, { value: 30, maxUses: 5 })).body.value.active).toBe(false);
  expect((await remove(id)).status).toBe(204);
  expect(await admin.listCoupons()).toEqual([]);
  expect((await admin.listAudit(`coupon:${id}`)).map(({ field, oldValue, newValue }) => [field, oldValue, newValue])).toEqual([
    ["deleted", "SAMPLE10", true],
    ["value", 20, 30],
    ["active", true, false],
    ["maxUses", null, 5],
    ["value", 10, 20],
    ["created", null, coupon()],
  ]);
  for (const res of [await edit(id), await active(id, true), await remove(id), await edit("nope"), await remove("0")]) expect(res.status).toBe(404);
});

it("has one coupon for each code, whatever the case and the spaces, until it is deleted", async () => {
  const first = (await add({ code: "  Été_2026 " })).body.value;
  expect(first.code).toBe("Été_2026");
  expect(await add({ code: "éTÉ_2026" })).toEqual({ status: 400, body: { ok: false, errors: ["code_taken"] } });
  expect((await edit(first.id, { code: "ÉTÉ_2026" })).status).toBe(200);
  const other = (await add()).body.value;
  expect((await edit(other.id, { code: "été_2026" })).body.errors).toEqual(["code_taken"]);
  await remove(first.id);
  expect((await add({ code: "été_2026" })).status).toBe(200);

  const same = await Promise.all(Array.from({ length: 5 }, () => add({ code: "TWICE" })));
  expect(same.map(({ status }) => status).sort()).toEqual([200, 400, 400, 400, 400]);
});

it.each<[string, object, string[]]>([
  ["a short code", { code: "AB" }, ["invalid_code"]],
  ["a code with a space inside", { code: "TEN OFF" }, ["invalid_code"]],
  ["no name", { name: " " }, ["invalid_name"]],
  ["an unknown type", { type: "gift" }, ["invalid_type"]],
  ["more than 100 %", { value: 101 }, ["invalid_value"]],
  ["agorot", { type: "amount", value: 9.5 }, ["invalid_value"]],
  ["a value as text", { value: "10" }, ["invalid_value"]],
  ["an unknown product", { productId: "nope" }, ["unknown_product"]],
  ["a minimum of 0", { minimumSubtotal: 0 }, ["invalid_minimum"]],
  ["a product and once, with a minimum", { minimumSubtotal: 500, productId: products[0].id, oncePerOrder: true }, ["product_with_minimum", "once_with_minimum"]],
  ["free shipping for one product", { type: "free_shipping", productId: products[0].id }, ["shipping_for_order_only"]],
  ["a sale price for every machine", { type: "fixed_price", value: 199 }, ["unknown_product"]],
  ["a sale price with a minimum", { type: "fixed_price", value: 199, productId: products[0].id, minimumSubtotal: 500 }, ["product_with_minimum"]],
  ["free machines without a number", { type: "buy_get", value: 2 }, ["invalid_free_quantity"]],
  ["too many free machines", { type: "buy_get", value: 51, freeQuantity: 51 }, ["invalid_value", "invalid_free_quantity"]],
  ["free machines with a minimum", { type: "buy_get", value: 2, freeQuantity: 1, minimumSubtotal: 500 }, ["buy_get_alone"]],
  ["an end before the start", { endsOn: "2026-11-30" }, ["invalid_dates"]],
  ["no start", { startsOn: null }, ["invalid_dates"]],
  ["a limit of 0", { maxUses: 0 }, ["invalid_max_uses"]],
])("refuses %s, like the made-up admin", async (_name, over, errors) => {
  expect(await add(over)).toEqual({ status: 400, body: { ok: false, errors } });
  expect(await admin.listCoupons()).toEqual([]);
  if (Object.values(over).some((value) => typeof value === "string" && value.trim() !== value)) return;
  expect(await createFakeAdminService().saveCoupon(null, coupon(over))).toEqual({ ok: false, errors });
});

it("saves free shipping with a minimum, whatever value came with it", async () => {
  expect((await add({ type: "free_shipping", value: null, minimumSubtotal: 500 })).body.value).toMatchObject({ value: 0, minimumSubtotal: 500 });
});

it("saves a sale price and free machines, and turns one into the other", async () => {
  const sale = { type: "fixed_price", value: 199, productId: products[0].id, oncePerOrder: true } as const;
  const { id } = (await add(sale)).body.value;
  expect((await admin.listCoupons())[0]).toMatchObject({ ...sale, freeQuantity: null });
  const gift = { type: "buy_get", value: 2, freeQuantity: 1 } as const;
  expect(await admin.saveCoupon(id, coupon(gift))).toMatchObject({ ok: true });
  expect((await admin.listCoupons())[0]).toMatchObject({ ...gift, productId: null, oncePerOrder: false });
  expect(await admin.saveCoupon(id, coupon())).toMatchObject({ ok: true });
  expect((await admin.listCoupons())[0]).toMatchObject({ type: "percent", freeQuantity: null });
});

describe("the number of uses", () => {
  it("counts paid orders only, gives back the cancelled and refunded ones, and can pass the limit", async () => {
    const { id } = (await add({ maxUses: 1 })).body.value;
    const uses = async () => (await admin.listCoupons())[0].uses;
    await order(id, "status = 'created'");
    await order(id, "status = 'failed'");
    expect(await uses()).toBe(0);
    await order(id);
    await order(id);
    expect(await uses()).toBe(2);
    await order(id, "status = 'paid', paid_at = now(), cancelled_at = now()");
    await order(id, "status = 'paid', paid_at = now(), refund = 'refunded', refund_how = 'refunded'");
    expect(await uses()).toBe(2);
    expect((await edit(id, { maxUses: 3 })).body.value.uses).toBe(2);
    await remove(id);
    expect(await query("SELECT count(*)::int AS n FROM orders WHERE coupon_id = $1", [id])).toEqual([{ n: 6 }]);
  });
});

it("is closed to strangers and to other sites", async () => {
  const { id } = (await add()).body.value;
  const calls = (origin?: string) => [
    create(request("POST", coupon(), origin), undefined),
    PUT(request("PUT", coupon(), origin), context(id)),
    DELETE(request("DELETE", undefined, origin), context(id)),
    setActive(request("POST", { active: false }, origin), context(id)),
  ];
  expect((await Promise.all(calls("https://other.test"))).map((res) => res.status)).toEqual([403, 403, 403, 403]);
  session.open = false;
  expect((await Promise.all(calls())).map((res) => res.status)).toEqual([401, 401, 401, 401]);
  session.open = true;
  expect(await admin.listCoupons()).toMatchObject([{ id, active: true }]);
  expect((await active(id, "no")).status).toBe(400);
  expect((await answer(await create(request("POST", []), undefined))).status).toBe(400);
});
