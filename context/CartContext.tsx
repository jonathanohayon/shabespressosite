"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, ReactNode } from "react";
import { useCatalog } from "@/context/CatalogContext";
import { MAX_QUANTITY, parseStoredCart, type CartItem } from "@/lib/cart-storage";
import { forgetCode } from "@/lib/coupons/link";
import type { Product } from "@/lib/products";

type CartState = {
  items: CartItem[];
  /** false until the cart has been read back from the browser */
  hydrated: boolean;
};

type CartAction =
  | { type: "ADD"; product: Product }
  | { type: "REMOVE"; productId: string }
  | { type: "UPDATE_QTY"; productId: string; quantity: number }
  | { type: "CLEAR" }
  | { type: "HYDRATE"; items: CartItem[] };

const STORAGE_KEY = "shabespresso-cart-v1";

function loadStoredItems(): CartItem[] {
  try {
    return parseStoredCart(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // Storage can be blocked, for example in private browsing.
    return [];
  }
}

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD": {
      const existing = state.items.find((i) => i.product.id === action.product.id);
      if (existing) {
        return {
          ...state,
          items: state.items.map((i) =>
            i.product.id === action.product.id ? { ...i, quantity: Math.min(i.quantity + 1, MAX_QUANTITY) } : i
          ),
        };
      }
      return { ...state, items: [...state.items, { product: action.product, quantity: 1 }] };
    }
    case "REMOVE":
      return { ...state, items: state.items.filter((i) => i.product.id !== action.productId) };
    case "UPDATE_QTY":
      if (action.quantity <= 0) {
        return { ...state, items: state.items.filter((i) => i.product.id !== action.productId) };
      }
      return {
        ...state,
        items: state.items.map((i) =>
          i.product.id === action.productId ? { ...i, quantity: Math.min(action.quantity, MAX_QUANTITY) } : i
        ),
      };
    case "CLEAR":
      return { ...state, items: [] };
    case "HYDRATE":
      return { items: action.items, hydrated: true };
    default:
      return state;
  }
}

/** `available`: false once the shop has taken the machine off sale. */
export type CartLine = CartItem & { available: boolean };

type CartContextType = {
  items: CartLine[];
  totalItems: number;
  totalPrice: number;
  /** false tant que le panier n'a pas été relu depuis le navigateur */
  hydrated: boolean;
  addItem: (product: Product) => void;
  removeItem: (productId: string) => void;
  updateQty: (productId: string, quantity: number) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextType | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { items: [], hydrated: false });
  const { hydrated } = state;

  useEffect(() => {
    dispatch({ type: "HYDRATE", items: loadStoredItems() });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(state.items.map((i) => ({ id: i.product.id, quantity: i.quantity })))
      );
    } catch {
      // stockage indisponible (navigation privée) : le panier reste en mémoire
    }
  }, [state.items, hydrated]);

  // Priced here rather than when added, so a cart never keeps yesterday's price.
  const { products } = useCatalog();
  const items = useMemo(
    () =>
      state.items.map(({ product, quantity }) => {
        const today = products.find((p) => p.id === product.id);
        return {
          product: today ? { ...product, price: today.price, originalPrice: today.originalPrice } : product,
          quantity,
          available: today?.available ?? true,
        };
      }),
    [state.items, products],
  );

  const totalItems = state.items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        totalPrice,
        hydrated,
        addItem: (product) => dispatch({ type: "ADD", product }),
        removeItem: (productId) => dispatch({ type: "REMOVE", productId }),
        updateQty: (productId, quantity) => dispatch({ type: "UPDATE_QTY", productId, quantity }),
        clearCart: () => {
          dispatch({ type: "CLEAR" });
          // The next purchase starts without the promo code of this one.
          forgetCode();
        },
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
