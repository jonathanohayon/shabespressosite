import { products, type Product } from "@/lib/products";

export type CartItem = { product: Product; quantity: number };

/** The server refuses more than this per product. */
export const MAX_QUANTITY = 99;

/** Only {id, quantity} is stored: names and prices always come from the catalogue. */
export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { id: string; quantity: number }[];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(({ id, quantity }) => {
      const product = products.find((p) => p.id === id);
      const qty = Math.min(Math.floor(Number(quantity)), MAX_QUANTITY);
      return product && qty > 0 ? [{ product, quantity: qty }] : [];
    });
  } catch {
    return [];
  }
}
