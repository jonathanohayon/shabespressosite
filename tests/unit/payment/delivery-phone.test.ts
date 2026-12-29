import { expect, it } from "vitest";
import { baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { buildOrderDraft } from "@/lib/payment/order";
import { checkout, customer } from "./helpers";

const accepted = (phone: string, shipping: object) => {
  const result = buildOrderDraft({ ...checkout(), customer: { ...customer, zip: "69000", phone }, shipping }, toPublicCatalog(baseShop()));
  return result.ok || result.problem.error;
};

it("asks for an Israeli number for a delivery in Israel, and there only", () => {
  const french = "+33 6 12 34 56 78";
  expect(accepted(french, { method: "home", country: "IL" })).toBe("invalid_customer");
  expect(accepted("050-123-4567", { method: "home", country: "IL" })).toBe(true);
  expect(accepted(french, { method: "home", country: "FR" })).toBe(true);
  expect(accepted(french, { method: "pickup", city: "Ashdod" })).toBe(true);
});
