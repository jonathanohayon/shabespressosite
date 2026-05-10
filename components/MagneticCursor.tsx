"use client";

import { useEffect } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

const RING_SIZE = 32;
const DOT_SIZE = 8;

export default function MagneticCursor() {
  const ringX = useMotionValue(-100);
  const ringY = useMotionValue(-100);
  const dotX = useMotionValue(-100);
  const dotY = useMotionValue(-100);

  const smoothRingX = useSpring(ringX, { stiffness: 150, damping: 15 });
  const smoothRingY = useSpring(ringY, { stiffness: 150, damping: 15 });

  const ringScale = useSpring(1, { stiffness: 200, damping: 20 });
  const dotOpacity = useSpring(1, { stiffness: 200, damping: 20 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isTouch || reducedMotion) return;

    const onMove = (e: MouseEvent) => {
      ringX.set(e.clientX - RING_SIZE / 2);
      ringY.set(e.clientY - RING_SIZE / 2);
      dotX.set(e.clientX - DOT_SIZE / 2);
      dotY.set(e.clientY - DOT_SIZE / 2);
    };
    const onOver = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const interactive = t.closest('a, button, [role="button"], .magnetic');
      ringScale.set(interactive ? 2 : 1);
      dotOpacity.set(interactive ? 0 : 1);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseover", onOver);
    document.body.classList.add("has-magnetic-cursor");
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseover", onOver);
      document.body.classList.remove("has-magnetic-cursor");
    };
  }, [ringX, ringY, dotX, dotY, ringScale, dotOpacity]);

  return (
    <>
      <motion.div
        aria-hidden
        data-testid="magnetic-cursor-ring"
        style={{ x: smoothRingX, y: smoothRingY, scale: ringScale }}
        className="magnetic-cursor pointer-events-none fixed left-0 top-0 z-[9999] h-8 w-8 rounded-full border border-[#c4521a] mix-blend-difference"
      />
      <motion.div
        aria-hidden
        data-testid="magnetic-cursor-dot"
        style={{ x: dotX, y: dotY, opacity: dotOpacity }}
        className="magnetic-cursor pointer-events-none fixed left-0 top-0 z-[9999] h-2 w-2 rounded-full bg-[#c4521a]"
      />
    </>
  );
}
