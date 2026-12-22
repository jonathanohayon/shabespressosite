"use client";

import { useEffect, useState } from "react";
import Price from "@/components/Price";
import AddToCartButton from "./AddToCartButton";

type Props = { slug: string; price: number; /** id of the main add-to-cart button */ watchId: string };

/**
 * Phone-only purchase bar, shown once the main button has scrolled away.
 * It is `sticky`, not `fixed`: at the end of the page it settles into its own
 * space, so it never covers the last block or the footer. It is taller than the
 * floating WhatsApp button and sits above it, so the two never overlap visibly.
 */
export default function StickyBuyBar({ slug, price, watchId }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top < window.innerHeight / 2),
      // The sticky navbar hides the top of the viewport.
      { rootMargin: "-64px 0px 0px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  return (
    <div
      className={`sticky bottom-0 z-[60] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] transition-opacity duration-200 md:hidden ${
        visible ? "opacity-100" : "invisible opacity-0"
      }`}
    >
      <div className="container-page flex min-h-[5.5rem] items-center justify-between gap-4">
        <Price amount={price} className="text-xl text-ink" />
        <AddToCartButton slug={slug} />
      </div>
    </div>
  );
}
