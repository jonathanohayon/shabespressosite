"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import { useRef, type ReactNode } from "react";

const RADIUS = 80;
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

  const onMouseMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist === 0 || dist > RADIUS) {
      x.set(0); y.set(0);
      return;
    }
    const factor = (1 - dist / RADIUS) * MAX_OFFSET;
    x.set((dx / dist) * factor);
    y.set((dy / dist) * factor);
  };
  const onMouseLeave = () => { x.set(0); y.set(0); };

  return (
    <div
      ref={ref}
      data-testid={testId}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={`magnetic inline-block ${className}`}
    >
      <motion.div style={{ x: sx, y: sy }} className="inline-block">
        {children}
      </motion.div>
    </div>
  );
}
