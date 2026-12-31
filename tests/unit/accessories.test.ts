import { expect, it } from "vitest";
import { baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { toForeign } from "@/lib/exchange-rate";
import { buildOrderDraft } from "@/lib/payment/order";
import { accessories, machines, productName } from "@/lib/products";
import { checkout } from "./payment/helpers";

const catalog = toPublicCatalog(baseShop());
const draft = (over: Record<string, unknown>) => {
  const result = buildOrderDraft(checkout(over), catalog);
  if (!result.ok) throw new Error(result.problem.error);
  return result.draft;
};
const [glasses, adapter] = accessories;

it("keeps the accessories out of the machines", () => {
  expect(machines).toHaveLength(3);
  expect(accessories.map(({ slug }) => slug)).toEqual(["soprano-glasses", "soprano-capsule-adapter"]);
});

it("costs $20 and $10 at the rate of the day it was priced", () => {
  expect(accessories.map(({ price }) => toForeign(price, { tenThousandths: 33_190 }))).toEqual([20, 10]);
});

it("names an accessory in the buyer's language on the order", () => {
  const items = [{ id: glasses.id, quantity: 1 }];
  expect(draft({ items, locale: "he" }).items[0].product.name).toBe(glasses.names!.he);
  expect(draft({ items, locale: "en" }).items[0].product.name).toBe("Set of 3 Soprano glasses");
  expect(productName(machines[0], "he")).toBe("Soprano Shabespresso");
});

it("pays one delivery for a machine and its accessories, without customs", () => {
  const items = [machines[0], glasses, adapter].map(({ id }) => ({ id, quantity: 1 }));
  expect(draft({ items }).total).toBe(295 + 66 + 33 + 35);
  const customer = { ...checkout().customer, zip: "10001" };
  expect(draft({ items, customer, shipping: { method: "home", country: "US" } }).total).toBe(295 + 66 + 33 + 75);
});

it("delivers accessories alone for one price anywhere, and never by pickup", () => {
  const items = [glasses, adapter].map(({ id }) => ({ id, quantity: 2 }));
  const customer = { ...checkout().customer, zip: "10001" };
  for (const country of ["IL", "FR", "US", "AU", "BR"]) {
    const { shipping, total } = draft({ items, customer, shipping: { method: "home", country } });
    expect([shipping.cost, total]).toEqual([35, 2 * (66 + 33) + 35]);
  }
  const pickup = { method: "pickup", city: catalog.pickupPoints[0].id };
  expect(buildOrderDraft(checkout({ items, shipping: pickup }), catalog)).toEqual({ ok: false, problem: { error: "invalid_shipping" } });
  expect(draft({ items: [...items, { id: machines[0].id, quantity: 1 }], shipping: pickup }).shipping.cost).toBe(0);
});
