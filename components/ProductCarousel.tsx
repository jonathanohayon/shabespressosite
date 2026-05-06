"use client";

import { useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";

function isVideo(src: string) {
  return src.endsWith(".mp4") || src.endsWith(".webm") || src.endsWith(".mov");
}

export default function ProductCarousel({ images, name, discount }: { images: string[]; name: string; discount: number }) {
  const [current, setCurrent] = useState(0);

  function prev() { setCurrent((i) => (i - 1 + images.length) % images.length); }
  function next() { setCurrent((i) => (i + 1) % images.length); }

  return (
    <div className="flex flex-col gap-4">
      {/* Main display */}
      <div className="relative rounded-2xl overflow-hidden aspect-square bg-[#faf7f4] border border-[rgba(196,82,26,0.08)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="absolute inset-0"
          >
            {isVideo(images[current]) ? (
              <video
                src={images[current]}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <Image src={images[current]} alt={`${name} ${current + 1}`} fill className="object-cover" priority />
            )}
          </motion.div>
        </AnimatePresence>

        {discount > 0 && (
          <div className="absolute top-5 right-5 bg-[#c4521a] text-white text-xs font-bold px-3 py-1.5 rounded-full z-10">
            -{discount}%
          </div>
        )}

        {images.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/80 backdrop-blur-sm border border-[rgba(196,82,26,0.15)] flex items-center justify-center text-[#c4521a] text-xl hover:bg-white transition-all duration-200 shadow-sm"
            >
              ‹
            </button>
            <button
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/80 backdrop-blur-sm border border-[rgba(196,82,26,0.15)] flex items-center justify-center text-[#c4521a] text-xl hover:bg-white transition-all duration-200 shadow-sm"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div className="flex gap-3">
          {images.map((src, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 transition-all duration-200 flex-shrink-0 bg-[#faf7f4] ${
                i === current
                  ? "border-[#c4521a] shadow-md"
                  : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              {isVideo(src) ? (
                <div className="w-full h-full flex items-center justify-center bg-[#1c0f08]/10">
                  <span className="text-2xl">▶</span>
                </div>
              ) : (
                <Image src={src} alt={`${name} ${i + 1}`} fill className="object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
