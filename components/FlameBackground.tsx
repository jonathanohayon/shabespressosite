"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";

// Double-flamme du logo Shabespresso retracée en SVG
function FlameSVG({ id, opacity }: { id: string; opacity: number }) {
  return (
    <svg width="56" height="110" viewBox="0 0 56 110" fill="none" style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`g${id}`} x1="28" y1="110" x2="32" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="rgba(139,53,16,0)"  />
          <stop offset="18%"  stopColor="rgba(196,82,26,0.9)" />
          <stop offset="55%"  stopColor="rgba(212,150,28,0.85)" />
          <stop offset="82%"  stopColor="rgba(212,170,48,0.7)" />
          <stop offset="100%" stopColor="rgba(245,225,140,0)" />
        </linearGradient>
        <filter id={`bl${id}`} x="-40%" y="-20%" width="180%" height="140%">
          <feGaussianBlur stdDeviation="1.5" />
        </filter>
      </defs>

      {/* Flamme principale — droite, grande, courbe en S */}
      <path
        d="M 30 106
           C 42 92, 50 74, 44 56
           C 40 42, 30 32, 34 18
           C 37  8, 43  2, 40  0
           C 37 -1, 32  6, 31 16
           C 28 32, 18 42, 16 57
           C 13 74, 20 92, 30 106 Z"
        fill={`url(#g${id})`}
        opacity={opacity}
      />

      {/* Flamme secondaire — gauche, plus petite */}
      <path
        d="M 27 100
           C 18 85, 12 67, 18 52
           C 22 40, 30 30, 27 18
           C 25 10, 19  4, 22  1
           C 24 -1, 28  5, 28 14
           C 28 28, 35 40, 32 54
           C 29 68, 22 84, 27 100 Z"
        fill={`url(#g${id})`}
        opacity={opacity * 0.65}
      />

      {/* Halo lumineux */}
      <ellipse cx="30" cy="96" rx="10" ry="6"
        fill="rgba(196,82,26,0.18)" filter={`url(#bl${id})`} />
    </svg>
  );
}

interface FlameData {
  id: string;
  x: number;        // % from left
  baseY: number;    // starting Y in px
  scale: number;
  opacity: number;
  duration: number;
  sway: number;
  delay: number;
}

function generateFlames(count: number, h: number): FlameData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i),
    x: 3 + (i / count) * 94 + (Math.random() - 0.5) * (94 / count),
    baseY: h * (0.35 + Math.random() * 0.65),
    scale: 0.4 + Math.random() * 3.2,
    opacity: 0.06 + Math.random() * 0.38,
    duration: 7 + Math.random() * 10,
    sway: 4 + Math.random() * 14,
    delay: Math.random() * -14,
  }));
}

export default function FlameBackground() {
  const [flames, setFlames] = useState<FlameData[]>([]);

  useEffect(() => {
    setFlames(generateFlames(22, window.innerHeight));
  }, []);

  return (
    <div className="absolute inset-0 bg-[#080401] overflow-hidden">

      {/* Lueur centrale chaude */}
      <div className="absolute inset-0 pointer-events-none" style={{
        background: "radial-gradient(ellipse 60% 55% at 50% 62%, rgba(196,82,26,0.12) 0%, rgba(140,60,10,0.06) 45%, transparent 75%)",
      }} />

      {flames.map((f) => {
        const riseDistance = 180 * f.scale + 80;

        return (
          <motion.div
            key={f.id}
            className="absolute"
            style={{
              left: `${f.x}%`,
              top: f.baseY,
              originX: "50%",
              originY: "100%",
              willChange: "transform, opacity",
            }}
            initial={{ y: 0, opacity: 0, scaleX: 1 }}
            animate={{
              y: [-0, -riseDistance],
              opacity: [0, f.opacity, f.opacity * 0.85, f.opacity * 0.5, 0],
              scaleX: [1, 0.88, 1.10, 0.92, 1],
              x: [0, f.sway * 0.5, -f.sway * 0.4, f.sway * 0.3, 0],
            }}
            transition={{
              duration: f.duration,
              delay: f.delay,
              repeat: Infinity,
              ease: "easeInOut",
              times: [0, 0.2, 0.5, 0.75, 1],
            }}
          >
            <div style={{ transform: `scale(${f.scale})`, transformOrigin: "50% 100%" }}>
              <FlameSVG id={f.id} opacity={1} />
            </div>
          </motion.div>
        );
      })}

      {/* Grain de film */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.04]" style={{
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        backgroundSize: "180px 180px",
      }} />
    </div>
  );
}
