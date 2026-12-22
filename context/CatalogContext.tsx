"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PublicCatalog } from "@/lib/catalog/types";

type Value = { catalog: PublicCatalog; refresh: () => Promise<void> };

const CatalogContext = createContext<Value | null>(null);

/**
 * Today's prices, delivery fees, pickup points and banner, for browser code.
 * A page can have been rendered a while ago, so the browser reads the catalogue
 * again on arrival; until then, or if that fails, it shows the page's own.
 */
export function CatalogProvider({ catalog, children }: { catalog: PublicCatalog; children: ReactNode }) {
  const [latest, setLatest] = useState<PublicCatalog | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as PublicCatalog;
      if (Array.isArray(data?.products)) setLatest(data);
    } catch {
      // Offline or restarting: checkout still refuses an outdated price.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the reply, not in the effect
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ catalog: latest ?? catalog, refresh }), [latest, catalog, refresh]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

function useValue(): Value {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog must be used inside CatalogProvider");
  return value;
}

export const useCatalog = (): PublicCatalog => useValue().catalog;

/** Reads the catalogue again, for a page where minutes matter. */
export const useRefreshCatalog = () => useValue().refresh;
