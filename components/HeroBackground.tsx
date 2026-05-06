"use client";

import { motion } from "framer-motion";

const orbs = [
  {
    color: "rgba(196,82,26,0.45)",
    size: 700,
    x: ["12%", "22%", "8%", "18%", "12%"],
    y: ["18%", "32%", "28%", "12%", "18%"],
    duration: 22,
  },
  {
    color: "rgba(212,140,28,0.35)",
    size: 580,
    x: ["68%", "55%", "72%", "62%", "68%"],
    y: ["55%", "42%", "65%", "48%", "55%"],
    duration: 27,
  },
  {
    color: "rgba(107,43,12,0.55)",
    size: 800,
    x: ["38%", "48%", "30%", "52%", "38%"],
    y: ["60%", "48%", "70%", "38%", "60%"],
    duration: 32,
  },
  {
    color: "rgba(180,90,20,0.3)",
    size: 500,
    x: ["78%", "65%", "82%", "70%", "78%"],
    y: ["18%", "28%", "12%", "22%", "18%"],
    duration: 19,
  },
  {
    color: "rgba(212,170,48,0.28)",
    size: 460,
    x: ["22%", "35%", "15%", "28%", "22%"],
    y: ["72%", "62%", "80%", "68%", "72%"],
    duration: 25,
  },
  {
    color: "rgba(140,60,18,0.4)",
    size: 620,
    x: ["52%", "42%", "60%", "48%", "52%"],
    y: ["22%", "35%", "18%", "30%", "22%"],
    duration: 29,
  },
];

export default function HeroBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#080401]">
      {orbs.map((orb, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: orb.size,
            height: orb.size,
            background: `radial-gradient(circle at 40% 40%, ${orb.color}, transparent 70%)`,
            filter: "blur(80px)",
            left: 0,
            top: 0,
            x: orb.x[0],
            y: orb.y[0],
            translateX: `-${orb.size / 2}px`,
            translateY: `-${orb.size / 2}px`,
          }}
          animate={{
            left: orb.x,
            top:  orb.y,
          }}
          transition={{
            duration: orb.duration,
            repeat: Infinity,
            ease: "easeInOut",
            times: [0, 0.25, 0.5, 0.75, 1],
          }}
        />
      ))}

      {/* Grain de film */}
      <div
        className="absolute inset-0 opacity-[0.045] pointer-events-none mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "150px 150px",
        }}
      />
    </div>
  );
}
