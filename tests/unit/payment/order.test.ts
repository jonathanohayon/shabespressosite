import { describe, expect, it } from "vitest";
import { HOME_DELIVERY_COST_IL, HOME_DELIVERY_COST_INTL, PICKUP_CITIES } from "@/config/shipping";
import { seedOverride } from "@/lib/catalog/seed";
import { NO_PICKUP_DETAILS, baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { NO_OVERRIDE } from "@/lib/catalog/pricing";
import { buildOrderDraft } from "@/lib/payment/order";
import { products } from "@/lib/products";
import { checkout, customer } from "./helpers";

const [a, b] = products;
/** Customs have tests of their own. */
const withoutCustoms = baseShop();
withoutCustoms.overrides.set(products[2].id, { ...seedOverride(products[2].id), customs: false });
const catalog = toPublicCatalog(withoutCustoms);

function draft(over: Record<string, unknown> = {}) {
  const result = buildOrderDraft(checkout(over), catalog);
  if (!result.ok) throw new Error(result.problem.error);
  return result.draft;
}
const errorOf = (input: unknown) => {
  const result = buildOrderDraft(input, catalog);
  return result.ok ? "accepted" : result.problem.error;
};

describe("server pricing", () => {
  it("prices lines from the catalogue and adds Israeli delivery", () => {
    const d = draft({ items: [{ id: a.id, quantity: 2 }, { id: b.id, quantity: 1 }] });
    expect(d.subtotal).toBe(a.price * 2 + b.price);
    expect(d.total).toBe(a.price * 2 + b.price + HOME_DELIVERY_COST_IL);
  });

  it("charges international delivery abroad and nothing for pickup", () => {
    const abroad = draft({
      shipping: { method: "home", country: "FR" },
      customer: { ...customer, zip: "75001" },
    });
    expect(abroad.shipping).toEqual({ method: "home", cost: HOME_DELIVERY_COST_INTL });
    expect(abroad.customer).toMatchObject({ country: "FR", zip: "75001" });

    const pickup = draft({ shipping: { method: "pickup", city: PICKUP_CITIES[0] } });
    expect(pickup.total).toBe(a.price * 2);
    expect(pickup.customer.country).toBe("IL");
  });

  const [soprano, tenor, baryton] = products;
  /** $99 at the rate used before the Bank of Israel has answered. */
  const BARYTON_ABROAD = 346;
  it.each<[string, [string, number][], string, number]>([
    ["a Baryton", [[baryton.id, 1]], "US", BARYTON_ABROAD],
    ["two Barytons", [[baryton.id, 2]], "US", 2 * BARYTON_ABROAD],
    ["a Baryton and other machines", [[soprano.id, 3], [baryton.id, 1], [tenor.id, 1]], "JP", BARYTON_ABROAD],
    ["Sopranos", [[soprano.id, 2]], "US", 75],
    ["a Soprano and a Tenor", [[soprano.id, 1], [tenor.id, 1]], "US", 75],
    ["two Barytons in Israel", [[baryton.id, 2]], "IL", 35],
  ])("charges the delivery of %s", (_name, lines, country, cost) => {
    const d = draft({
      items: lines.map(([id, quantity]) => ({ id, quantity })),
      shipping: { method: "home", country },
      customer: { ...customer, zip: "10001" },
    });
    expect(d.shipping.cost).toBe(cost);
    expect(d.total).toBe(d.subtotal + cost);
  });

  it("charges nothing to pick up a Baryton, and refuses a total with the old fee", () => {
    const items = [{ id: baryton.id, quantity: 1 }];
    expect(draft({ items, shipping: { method: "pickup", city: PICKUP_CITIES[0] } }).shipping.cost).toBe(0);
    const abroad = { items, shipping: { method: "home", country: "US" }, customer: { ...customer, zip: "10001" } };
    expect(buildOrderDraft({ ...checkout(abroad), expectedTotal: baryton.price + 75 }, catalog)).toEqual({
      ok: false, problem: { error: "price_changed", amount: baryton.price + BARYTON_ABROAD },
    });
    expect(buildOrderDraft({ ...checkout(abroad), expectedTotal: baryton.price + BARYTON_ABROAD }, catalog).ok).toBe(true);
  });

  it("tells a free delivery abroad from an empty fee", () => {
    const shop = baseShop();
    shop.overrides.set(soprano.id, { ...NO_OVERRIDE, deliveryAbroad: 0 });
    const ask = { shipping: { method: "home", country: "US" }, customer: { ...customer, zip: "10001" } };
    expect(buildOrderDraft(checkout(ask), toPublicCatalog(shop))).toMatchObject({ ok: true, draft: { shipping: { cost: 0 } } });
  });

  it("ignores every price, cost and total sent by the browser", () => {
    const tampered = {
      ...checkout({
        items: [{ id: a.id, quantity: 2, price: 0.01, product: { id: a.id, name: "x", price: 0.01 } }],
        shipping: { method: "home", country: "IL", cost: -500 },
      }),
      total: 0.01,
      subtotal: 0.01,
      shippingCost: 0,
    };
    expect(buildOrderDraft(tampered, catalog)).toEqual(buildOrderDraft(checkout(), catalog));
  });

  it("trims customer fields and drops unknown ones", () => {
    const d = draft({ customer: { ...customer, firstName: "  Dana ", admin: true, country: "FR" } });
    expect(d.customer).toEqual({ ...customer, country: "IL" });
  });
});

describe("what the admin changed", () => {
  const NOW = new Date("2026-12-22T12:00:00Z");
  const shop = baseShop();
  shop.settings.delivery = { israel: 40, international: 90 };
  shop.settings.pickupPoints[0].active = false;
  shop.settings.pickupPoints.push({ id: "Haifa", name: { fr: "Haïfa", en: "Haifa", he: "חיפה" }, active: true, ...NO_PICKUP_DETAILS });
  shop.overrides.set(a.id, { price: 300, sale: { price: 250, startsOn: null, endsOn: "2026-12-22" }, available: true, deliveryAbroad: null, deliveryAbroadUsd: null, customs: false });
  shop.overrides.set(b.id, { ...NO_OVERRIDE, available: false });
  const ask = (over: Record<string, unknown>, at = NOW) => buildOrderDraft(checkout(over), toPublicCatalog(shop, at));

  it("charges the sale until its last day, then the new price, with the new fee", () => {
    expect(ask({})).toMatchObject({ ok: true, draft: { subtotal: 500, total: 540 } });
    expect(ask({}, new Date("2026-12-22T22:00:00Z"))).toMatchObject({ ok: true, draft: { subtotal: 600, total: 640 } });
  });

  it("offers active cities only", () => {
    expect(ask({ shipping: { method: "pickup", city: "Haifa" } })).toMatchObject({ ok: true });
    expect(ask({ shipping: { method: "pickup", city: PICKUP_CITIES[0] } })).toEqual({ ok: false, problem: { error: "invalid_shipping" } });
  });

  it("refuses a machine that is off sale, by name", () => {
    const items = [{ id: a.id, quantity: 1 }, { id: b.id, quantity: 1 }];
    expect(ask({ items })).toEqual({ ok: false, problem: { error: "unavailable", productIds: [b.id] } });
  });

  it("compares the total the buyer saw and never charges it", () => {
    expect(ask({ expectedTotal: 540 })).toMatchObject({ ok: true, draft: { total: 540 } });
    for (const expectedTotal of [1, 539, 640, 540.01, NaN]) {
      expect(ask({ expectedTotal })).toEqual({ ok: false, problem: { error: "price_changed", amount: 540 } });
    }
    expect(ask({ expectedTotal: "540" })).toEqual({ ok: false, problem: { error: "invalid_request" } });
  });
});

describe("rejections", () => {
  it("accepts the reference request (control)", () => {
    expect(errorOf(checkout())).toBe("accepted");
    expect(errorOf(checkout({ items: [{ id: a.id, quantity: 99 }] }))).toBe("accepted");
  });

  it.each<[string, unknown]>([
    ["no items", []],
    ["not a list", { id: a.id, quantity: 1 }],
    ["unknown product", [{ id: "nope", quantity: 1 }]],
    ["inherited name", [{ id: "__proto__", quantity: 1 }]],
    ["duplicate line", [{ id: a.id, quantity: 1 }, { id: a.id, quantity: 1 }]],
    ...[0, -1, 1.5, 100, "2", null, true].map((q): [string, unknown] => [
      `quantity ${JSON.stringify(q)}`,
      [{ id: a.id, quantity: q }],
    ]),
  ])("items: %s", (_name, items) => {
    expect(errorOf(checkout({ items }))).toBe("invalid_items");
  });

  it.each([
    ["missing", undefined],
    ["unknown method", { method: "drone", country: "IL" }],
    ["unknown country", { method: "home", country: "XX" }],
    ["lower-case country", { method: "home", country: "il" }],
    ["no country", { method: "home" }],
    ["unknown pickup city", { method: "pickup", city: "Paris" }],
    ["pickup without a city", { method: "pickup" }],
  ])("shipping: %s", (_name, shipping) => {
    expect(errorOf(checkout({ shipping }))).toBe("invalid_shipping");
  });

  it.each<[string, object]>([
    ...Object.keys(customer).map((f): [string, object] => [`blank ${f}`, { [f]: "  " }]),
    ["non-text name", { firstName: { a: 1 } }],
    ["over-long address", { address: "x".repeat(201) }],
    ["line break in the name", { firstName: "Dana\nBcc: x" }],
    ["e-mail without a domain", { email: "dana@example" }],
    ["two e-mails", { email: "a@example.test,b@example.test" }],
    ["e-mail with a display name", { email: "x<dana@example.test>" }],
    ["non-text zip", { zip: 75001 }],
  ])("customer: %s", (_name, over) => {
    expect(errorOf(checkout({ customer: { ...customer, ...over } }))).toBe("invalid_customer");
  });

  it("asks for no address when the buyer comes to fetch the order", () => {
    const { firstName, lastName, email, phone } = customer;
    const shipping = { method: "pickup", city: "Jerusalem" };
    const result = buildOrderDraft(checkout({ shipping, customer: { firstName, lastName, email, phone } }), catalog);
    expect(result).toMatchObject({ ok: true, draft: { customer: { address: "", city: "", country: "IL" }, shipping: { cost: 0 } } });
    expect(errorOf(checkout({ shipping, customer: { firstName, lastName, email } }))).toBe("invalid_customer");
    expect(errorOf(checkout({ shipping, customer: { firstName, lastName, email, phone, address: 1 } }))).toBe("invalid_customer");
  });

  it("requires a zip outside Israel only", () => {
    expect(errorOf(checkout({ shipping: { method: "home", country: "FR" } }))).toBe("invalid_customer");
  });

  it.each([[null], [[]], ["text"], [checkout({ locale: "de" })], [checkout({ locale: undefined })]])(
    "request: %j",
    (input) => expect(errorOf(input)).toBe("invalid_request"),
  );
});
