"use client";

import { motion, useInView } from "framer-motion";
import { useRef, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "left" | "right" | "none";
  /** Vertical translation distance in pixels (default 50). */
  distance?: number;
  /** Initial blur in pixels (default 4). */
  blur?: number;
  /** Reveal duration in seconds (default 0.8). */
  duration?: number;
};

const EASE = [0.25, 0.46, 0.45, 0.94] as const;

export default function AnimatedSection({
  children,
  className = "",
  delay = 0,
  direction = "up",
  distance = 50,
  blur = 4,
  duration = 0.8,
}: Props) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  const initial =
    direction === "up"   ? { opacity: 0, y: distance, filter: `blur(${blur}px)` } :
    direction === "left" ? { opacity: 0, x: -distance, filter: `blur(${blur}px)` } :
    direction === "right"? { opacity: 0, x: distance, filter: `blur(${blur}px)` } :
                           { opacity: 0 };

  const animate = isInView
    ? { opacity: 1, y: 0, x: 0, filter: "blur(0px)" }
    : initial;

  return (
    <motion.div
      ref={ref}
      initial={initial}
      animate={animate}
      transition={{ duration, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
