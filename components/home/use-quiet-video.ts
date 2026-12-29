"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A silent video that is downloaded and played only while on screen, once the page has
 * loaded, and never by itself for a visitor who asked for less movement or less data.
 * `delay`: ms that the picture before it keeps the screen, after the page has loaded.
 */
export function useQuietVideo(delay = 0) {
  const ref = useRef<HTMLVideoElement>(null);
  /** The visitor's own choice, which scrolling does not undo. */
  const stopped = useRef(false);
  const visible = useRef(false);
  const [playing, setPlaying] = useState(false);

  /** Refused by the browser: the picture and the button stay. */
  const play = useCallback(() => {
    if (visible.current && !stopped.current) ref.current?.play().catch(() => {});
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    stopped.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(connection?.saveData);
    const observer = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        visible.current = isIntersecting;
        if (isIntersecting) play();
        else video.pause();
      },
      { threshold: 0.25 },
    );
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      timer = setTimeout(() => observer.observe(video), delay);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [play, delay]);

  const toggle = (running: boolean) => {
    stopped.current = running;
    if (running) ref.current?.pause();
    else ref.current?.play().catch(() => {});
  };

  return { ref, playing, play, toggle, events: { onPlay: () => setPlaying(true), onPause: () => setPlaying(false) } };
}
