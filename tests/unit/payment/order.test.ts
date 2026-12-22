import { describe, expect, it } from "vitest";
import { HOME_DELIVERY_COST_IL, HOME_DELIVERY_COST_INTL, PICKUP_CITIES } from "@/config/shipping";
import { buildOrderDraft } from "@/lib/payment/order";
import { products } from "@/lib/products";
import { checkout, customer } from "./helpers";

const [a, b] = products;

function draft(over: Record<string, unknown> = {}) {
  const result = buildOrderDraft(checkout(over));
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}
const errorOf = (input: unknown) => {
  const result = buildOrderDraft(input);
  return result.ok ? "accepted" : result.error;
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
    expect(buildOrderDraft(tampered)).toEqual(buildOrderDraft(checkout()));
  });

  it("trims customer fields and drops unknown ones", () => {
    const d = draft({ customer: { ...customer, firstName: "  Dana ", admin: true, country: "FR" } });
    expect(d.customer).toEqual({ ...customer, country: "IL" });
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

  it("requires a zip outside Israel only", () => {
    expect(errorOf(checkout({ shipping: { method: "home", country: "FR" } }))).toBe("invalid_customer");
  });

  it.each([[null], [[]], ["text"], [checkout({ locale: "de" })], [checkout({ locale: undefined })]])(
    "request: %j",
    (input) => expect(errorOf(input)).toBe("invalid_request"),
  );
});
