"use client";

import { useEffect, useState } from "react";
import { useCatalog } from "@/context/CatalogContext";
import AddToCartButton from "./AddToCartButton";
import ProductPrice from "./ProductPrice";

type Props = { slug: string; /** id of the main add-to-cart button */ watchId: string };

/**
 * Phone-only purchase bar, shown once the main button has scrolled away.
 * It is `sticky`, not `fixed`: at the end of the page it settles into its own
 * space, so it never covers the last block or the footer. It is taller than the
 * floating WhatsApp button and sits above it, so the two never overlap visibly.
 */
export default function StickyBuyBar({ slug, watchId }: Props) {
  const [visible, setVisible] = useState(false);
  const available = useCatalog().products.find((p) => p.slug === slug)?.available;

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      // Top: the sticky navbar hides that strip. Bottom: everything below the
      // fold counts as visible, so only scrolling past the button shows the bar,
      // even when the page jumps straight over it.
      { rootMargin: "-64px 0px 100000px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId, available]);

  if (!available) return null;
  return (
    <div
      className={`sticky bottom-0 z-[60] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] transition-opacity duration-200 md:hidden ${
        visible ? "opacity-100" : "invisible opacity-0"
      }`}
    >
      <div className="container-page flex min-h-[5.5rem] items-center justify-between gap-4">
        <ProductPrice slug={slug} />
        <AddToCartButton slug={slug} className="shrink-0 px-5 whitespace-nowrap" />
      </div>
    </div>
  );
}
