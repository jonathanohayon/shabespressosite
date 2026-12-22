"use client";

import { useEffect } from "react";

/**
 * Fades in the page's [data-reveal] elements the first time they are reached.
 * Only what is still below the screen gets hidden, and only from here: without
 * JavaScript, or with reduced motion, everything is simply visible.
 */
export default function RevealOnScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const waiting = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          target.setAttribute("data-reveal", "in");
          observer.unobserve(target);
        }
      },
      // Everything above the fold counts, so a jump down the page leaves no gap.
      { rootMargin: "100000px 0px -8% 0px" },
    );
    for (const el of waiting) {
      el.setAttribute("data-reveal", "wait");
      observer.observe(el);
    }
    return () => {
      observer.disconnect();
      for (const el of waiting) el.setAttribute("data-reveal", "in");
    };
  }, []);

  return null;
}
