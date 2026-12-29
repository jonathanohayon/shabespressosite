"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/**
 * A short silent loop. It is downloaded and played only while on screen, and never
 * by itself for a visitor who asked for less movement or less data.
 */
export default function EspressoLoop() {
  const t = useTranslations("Home.steps");
  const ref = useRef<HTMLVideoElement>(null);
  /** The visitor's own choice, which scrolling does not undo. */
  const stopped = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    stopped.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(connection?.saveData);
    const observer = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) video.pause();
        // Refused by the browser: the poster and the button stay.
        else if (!stopped.current) video.play().catch(() => {});
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  function toggle() {
    stopped.current = playing;
    if (playing) ref.current?.pause();
    else ref.current?.play().catch(() => {});
  }

  return (
    <div data-reveal="" className="relative mt-10 overflow-hidden rounded-xl bg-sand md:mt-14">
      <video
        ref={ref}
        poster="/espresso-loop.jpg"
        aria-label={t("video")}
        muted
        loop
        playsInline
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="aspect-video w-full object-cover md:aspect-[2/1]"
      >
        <source src="/espresso-loop-small.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/espresso-loop.mp4" type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={toggle}
        aria-label={t(playing ? "pause" : "play")}
        className="absolute end-3 bottom-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-ink/70 text-paper hover:bg-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} />
        </svg>
      </button>
    </div>
  );
}
