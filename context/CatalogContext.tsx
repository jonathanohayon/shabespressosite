"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicCatalog } from "@/lib/catalog/types";

const CatalogContext = createContext<PublicCatalog | null>(null);

/** Today's prices, delivery fees, pickup points and banner, for browser code. */
export function CatalogProvider({ catalog, children }: { catalog: PublicCatalog; children: ReactNode }) {
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): PublicCatalog {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error("useCatalog must be used inside CatalogProvider");
  return catalog;
}
