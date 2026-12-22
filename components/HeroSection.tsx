"use client";

import { motion, useScroll, useTransform, useMotionValue, useSpring } from "framer-motion";
import { useRef, useEffect } from "react";
import { Link } from "@/lib/navigation";
import { useTranslations } from "next-intl";

export default function HeroSection() {
  const ref = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoMobileRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const desktop = videoRef.current;
    if (desktop) { desktop.playbackRate = 0.6; desktop.play().catch(() => {}); }
    const mobile = videoMobileRef.current;
    if (mobile) { mobile.playbackRate = 0.4; mobile.play().catch(() => {}); }
  }, []);
  const t = useTranslations("Hero");
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const scrollY_img    = useTransform(scrollYProgress, [0, 1], ["0%", "20%"]);
  const scrollScale    = useTransform(scrollYProgress, [0, 1], [1, 1.08]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0]);
  const contentY       = useTransform(scrollYProgress, [0, 1], ["0%", "10%"]);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const imgParX = useSpring(useTransform(mouseX, [0, 1], [-12, 12]), { stiffness: 60, damping: 20 });
  const imgParY = useSpring(useTransform(mouseY, [0, 1], [-8, 8]),   { stiffness: 60, damping: 20 });

  function onMouseMove(e: React.MouseEvent) {
    mouseX.set(e.clientX / window.innerWidth);
    mouseY.set(e.clientY / window.innerHeight);
  }

  const words = [t("line1"), t("line2"), t("line3"), t("line4")];

  return (
    <section
      ref={ref}
      onMouseMove={onMouseMove}
      className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#fdf6ee]"
    >
      {/* ── VIDEO BACKGROUND ── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Desktop */}
        <video
          ref={videoRef}
          src="/bg.mp4"
          autoPlay
          muted
          playsInline
          className="hidden md:block absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "top center" }}
          onTimeUpdate={(e) => {
            if (e.currentTarget.currentTime >= 8) e.currentTarget.currentTime = 8;
          }}
          onEnded={(e) => {
            const vid = e.currentTarget;
            vid.currentTime = 0;
            vid.play().catch(() => {});
          }}
        />
        {/* Mobile */}
        <video
          ref={videoMobileRef}
          src="/bg-mobile.mp4"
          autoPlay
          muted
          playsInline
          className="block md:hidden absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "50% top" }}
          onTimeUpdate={(e) => {
            if (e.currentTarget.currentTime >= 8) e.currentTarget.currentTime = 8;
          }}
          onEnded={(e) => {
            const vid = e.currentTarget;
            vid.currentTime = 0;
            vid.play().catch(() => {});
          }}
        />
      </div>

      {/* Fondu bas : raccord avec la section suivante */}
      <div className="absolute bottom-0 left-0 right-0 h-48 pointer-events-none bg-gradient-to-t from-white via-white/95 via-35% to-transparent" />

      {/* Ligne cuivrée en haut */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#c4521a]/40 to-transparent" />

      {/* ── CONTENT ── */}
      <motion.div
        style={{ opacity: contentOpacity, y: contentY }}
        className="relative z-10 text-center px-4 max-w-5xl mx-auto"
      >
        {/* Voile clair derrière le texte pour la lisibilité */}
        <div
          aria-hidden
          className="md:hidden absolute -inset-x-8 -inset-y-10 -z-10 pointer-events-none bg-white/80 blur-2xl"
        />
        <div
          aria-hidden
          className="hidden md:block absolute -inset-x-6 -inset-y-12 -z-10 pointer-events-none"
          style={{ background: "radial-gradient(ellipse at center, rgba(255,255,255,0.86) 0%, rgba(255,255,255,0.7) 45%, rgba(255,255,255,0) 72%)" }}
        />
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="text-[#c4521a] text-sm tracking-[0.35em] uppercase mb-8 flex items-center justify-center gap-4"
        >
          <span className="inline-block w-12 h-px bg-gradient-to-r from-transparent to-[#c4521a]/60" />
          {t("badge")}
          <span className="inline-block w-12 h-px bg-gradient-to-l from-transparent to-[#c4521a]/60" />
        </motion.p>

        <div className="font-[family-name:var(--font-playfair)] text-4xl sm:text-6xl md:text-8xl font-bold leading-none mb-8 tracking-tight">
          {words.map((word, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 + i * 0.08, ease: [0.25, 0.46, 0.45, 0.94] }}
              className={`inline-block mr-[0.3em] drop-shadow-sm ${i % 2 === 0 ? "text-[#1c0f08]" : "shimmer"}`}
            >
              {word}
            </motion.span>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.45 }}
          className="text-[#4a2f1f] text-base sm:text-lg max-w-lg mx-auto mb-8 sm:mb-12 leading-relaxed px-2"
        >
          {t("subtitle")}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="flex flex-col sm:flex-row gap-4 justify-center items-center"
        >
          <Link href="/products" className="btn-gold px-10 py-4 rounded-full text-sm tracking-widest uppercase shadow-lg">
            {t("ctaPrimary")}
          </Link>
          <Link href="/#features" className="text-[#c4521a] text-sm tracking-widest uppercase border border-[#c4521a]/50 bg-white/70 backdrop-blur-sm px-10 py-4 rounded-full hover:border-[#c4521a]/80 hover:bg-white transition-all duration-300">
            {t("ctaSecondary")}
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.65 }}
          className="mt-10 sm:mt-20 grid grid-cols-3 gap-4 sm:gap-8 max-w-lg mx-auto"
        >
          {[
            { value: t("stat1Value"), label: t("stat1Label") },
            { value: t("stat2Value"), label: t("stat2Label") },
            { value: t("stat3Value"), label: t("stat3Label") },
          ].map(({ value, label }) => (
            <div key={label} className="text-center">
              <p className="text-[#c4521a] font-[family-name:var(--font-playfair)] text-xl sm:text-2xl font-bold">{value}</p>
              <p className="text-[#5a3d2b] text-[10px] sm:text-xs mt-1 tracking-wide">{label}</p>
            </div>
          ))}
        </motion.div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.3, duration: 1 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10"
      >
        <motion.div
          animate={{ y: [0, 8, 0] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          className="w-px h-10 bg-gradient-to-b from-[#c4521a]/60 to-transparent"
        />
      </motion.div>
    </section>
  );
}
