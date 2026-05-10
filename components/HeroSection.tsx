"use client";

import { motion, useScroll, useTransform, useMotionValue } from "framer-motion";
import { useRef, useEffect } from "react";
import { Link } from "@/lib/navigation";
import { useTranslations } from "next-intl";
import MagneticButton from "@/components/MagneticButton";

const VIDEO_END_SECONDS = 8;

export default function HeroSection() {
  const ref = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoMobileRef = useRef<HTMLVideoElement>(null);
  const t = useTranslations("Hero");

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const videoTime = useTransform(scrollYProgress, [0, 0.5], [0, VIDEO_END_SECONDS]);

  const contentOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0]);

  // 3-layer parallax: background slowest, video reference (no transform), content fastest
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "-12%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "-30%"]);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  function onMouseMove(e: React.MouseEvent) {
    mouseX.set(e.clientX / window.innerWidth);
    mouseY.set(e.clientY / window.innerHeight);
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const desktop = window.matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const desktopVideo = videoRef.current;
    const mobileVideo = videoMobileRef.current;

    if (desktop && !reducedMotion && desktopVideo) {
      // Scrub mode: pause the video, react to scroll
      desktopVideo.pause();
      desktopVideo.currentTime = 0;
      const unsub = videoTime.on("change", (val) => {
        if (Number.isFinite(val)) desktopVideo.currentTime = Math.max(0, Math.min(VIDEO_END_SECONDS, val));
      });
      return unsub;
    }
    // Mobile / reduced-motion: autoplay loop (existing behavior)
    if (desktopVideo) { desktopVideo.playbackRate = 0.6; desktopVideo.play().catch(() => {}); }
    if (mobileVideo) { mobileVideo.playbackRate = 0.4; mobileVideo.play().catch(() => {}); }
  }, [videoTime]);

  const words = [t("line1"), t("line2"), t("line3"), t("line4")];

  return (
    <section
      ref={ref}
      onMouseMove={onMouseMove}
      className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#fdf6ee]"
    >
      {/* PARALLAX LAYER 1: BACKGROUND */}
      <motion.div style={{ y: bgY }} className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-[#fdf6ee] via-transparent to-[#1c0f08]/20" />
      </motion.div>

      {/* PARALLAX LAYER 2: VIDEO */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <video
          ref={videoRef}
          src="/bg.mp4"
          muted
          playsInline
          className="hidden md:block absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "top center" }}
        />
        <video
          ref={videoMobileRef}
          src="/bg-mobile.mp4"
          autoPlay
          muted
          playsInline
          loop
          className="block md:hidden absolute inset-0 w-full h-full"
          style={{ objectFit: "cover", objectPosition: "50% top" }}
        />
      </div>

      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#c4521a]/40 to-transparent" />

      {/* PARALLAX LAYER 3: CONTENT (fastest) */}
      <motion.div
        style={{ opacity: contentOpacity, y: contentY }}
        className="relative z-10 text-center px-4 max-w-5xl mx-auto"
      >
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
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
              initial={{ opacity: 0, y: 60, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.9, delay: 0.5 + i * 0.15, ease: [0.25, 0.46, 0.45, 0.94] }}
              className={`inline-block mr-[0.3em] drop-shadow-sm ${i % 2 === 0 ? "text-[#1c0f08]" : "shimmer"}`}
            >
              {word}
            </motion.span>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.2 }}
          className="text-[#c8a882] text-base sm:text-lg max-w-lg mx-auto mb-8 sm:mb-12 leading-relaxed px-2"
        >
          {t("subtitle")}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 1.5 }}
          className="flex flex-col sm:flex-row gap-4 justify-center items-center"
        >
          <MagneticButton testId="magnetic-hero-primary">
            <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase shadow-lg">
              {t("ctaPrimary")}
            </Link>
          </MagneticButton>
          <MagneticButton testId="magnetic-hero-secondary">
            <Link href="/#features" className="inline-block text-[#c4521a] text-sm tracking-widest uppercase border border-[#c4521a]/30 px-10 py-4 rounded-full hover:border-[#c4521a]/60 hover:bg-[#c4521a]/5 transition-all duration-300">
              {t("ctaSecondary")}
            </Link>
          </MagneticButton>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1.8 }}
          className="mt-10 sm:mt-20 grid grid-cols-3 gap-4 sm:gap-8 max-w-lg mx-auto"
        >
          {[
            { value: t("stat1Value"), label: t("stat1Label") },
            { value: t("stat2Value"), label: t("stat2Label") },
            { value: t("stat3Value"), label: t("stat3Label") },
          ].map(({ value, label }) => (
            <div key={label} className="text-center">
              <p className="shimmer font-[family-name:var(--font-playfair)] text-xl sm:text-2xl font-bold">{value}</p>
              <p className="text-[#9a7255] text-[10px] sm:text-xs mt-1 tracking-wide">{label}</p>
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
