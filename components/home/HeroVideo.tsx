"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import PlayButton from "./PlayButton";
import { useQuietVideo } from "./use-quiet-video";

/** How long the photo has the screen on arrival. */
const FIRST_PHOTO_MS = 3_000;
/** How long the photo comes back between two runs of the video. */
const PHOTO_MS = 5_000;

/** The photo given as `children` shows first; the video fades in over it, then gives it back. */
export default function HeroVideo({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Home");
  const { ref, playing, play, toggle, events } = useQuietVideo(FIRST_PHOTO_MS);
  /** The video covers the photo, even paused by the visitor. */
  const [shown, setShown] = useState(false);
  /** The photo is back for a moment: the video will run again by itself. */
  const [resting, setResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = playing || resting;

  const stopRest = () => {
    clearTimeout(timer.current);
    setResting(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative mx-auto max-w-xl">
      <div className={`transition-opacity duration-1000 ${shown ? "opacity-0" : ""}`}>{children}</div>
      <video
        ref={ref}
        aria-label={t("hero.video")}
        muted
        playsInline
        preload="none"
        {...events}
        // Not on "play": the first frames may still be on their way.
        onPlaying={() => {
          stopRest();
          setShown(true);
        }}
        onEnded={() => {
          setShown(false);
          setResting(true);
          timer.current = setTimeout(() => {
            setResting(false);
            play();
          }, PHOTO_MS);
        }}
        className={`photo-fade absolute inset-0 size-full object-cover transition-opacity duration-1000 ${shown ? "" : "opacity-0"}`}
      >
        <source src="/hero-soprano-small.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/hero-soprano.mp4" type="video/mp4" />
      </video>
      <PlayButton
        running={running}
        label={t(running ? "steps.pause" : "steps.play")}
        onClick={() => {
          stopRest();
          toggle(running);
        }}
        className="max-md:end-5"
      />
    </div>
  );
}
