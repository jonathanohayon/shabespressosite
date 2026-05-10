"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import { useRef, useEffect, type ReactNode } from "react";

const EDGE_RADIUS = 80;  // px from the nearest edge of the element
const MAX_OFFSET = 12;

type Props = {
  children: ReactNode;
  className?: string;
  testId?: string;
};

export default function MagneticButton({ children, className = "", testId }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 200, damping: 18 });
  const sy = useSpring(y, { stiffness: 200, damping: 18 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      // Distance from nearest edge (negative = inside the element)
      const edgeDx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
      const edgeDy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
      const edgeDist = Math.hypot(edgeDx, edgeDy);

      if (edgeDist > EDGE_RADIUS) {
        x.set(0); y.set(0);
        return;
      }

      // Force direction toward center
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const centerDist = Math.hypot(dx, dy) || 1;

      const factor = (1 - edgeDist / EDGE_RADIUS) * MAX_OFFSET;
      x.set((dx / centerDist) * factor);
      y.set((dy / centerDist) * factor);
    };

    const handleMouseLeave = () => { x.set(0); y.set(0); };

    window.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [x, y]);

  return (
    <div
      ref={ref}
      data-testid={testId}
      className={`magnetic inline-block ${className}`}
    >
      <motion.div style={{ x: sx, y: sy }} className="inline-block">
        {children}
      </motion.div>
    </div>
  );
}
