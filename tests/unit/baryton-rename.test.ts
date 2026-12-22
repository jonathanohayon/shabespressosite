import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { parseStoredCart } from "@/lib/cart-storage";
import { buildOrderDraft } from "@/lib/payment/order";
import { getProductBySlug, products } from "@/lib/products";
import { checkout } from "./payment/helpers";

const OLD_CART = JSON.stringify([{ id: "platinium-shabespresso", quantity: 2 }]);

describe("Platinium renamed to Baryton", () => {
  it("prices a Baryton order at 1,920 under its new name", () => {
    const id = getProductBySlug("baryton-shabespresso")!.id;
    const result = buildOrderDraft(
      checkout({ items: [{ id, quantity: 1 }], shipping: { method: "pickup", city: "Jerusalem" } }),
      toPublicCatalog(baseShop()),
    );
    if (!result.ok) throw new Error(result.problem.error);
    expect(result.draft.total).toBe(1920);
    expect(result.draft.items[0].product.name).toBe("Baryton Shabespresso");
  });

  it("still resolves and prices a cart saved with the old id", () => {
    const [line] = parseStoredCart(OLD_CART);
    expect(line.product.slug).toBe("baryton-shabespresso");
    expect(line.quantity).toBe(2);

    const result = buildOrderDraft(
      checkout({
        items: [{ id: line.product.id, quantity: line.quantity }],
        shipping: { method: "pickup", city: "Jerusalem" },
      }),
      toPublicCatalog(baseShop()),
    );
    if (!result.ok) throw new Error(result.problem.error);
    expect(result.draft.total).toBe(3840);
  });

  it("lists only the new address in the sitemap", () => {
    const urls = sitemap().map(({ url }) => url);
    expect(urls.filter((url) => url.endsWith("/products/baryton-shabespresso"))).toHaveLength(3);
    expect(urls.filter((url) => url.includes("platinium"))).toEqual([]);
  });

  it.each(["fr", "en", "he"])("has a home page line for every machine in %s", async (locale) => {
    const { Home } = (await import(`../../messages/home/${locale}.json`)).default;
    expect(Object.keys(Home.machines.for).sort()).toEqual(products.map((p) => p.slug).sort());
  });
});
