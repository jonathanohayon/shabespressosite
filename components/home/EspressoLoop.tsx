"use client";

import { useTranslations } from "next-intl";
import PlayButton from "./PlayButton";
import { useQuietVideo } from "./use-quiet-video";

export default function EspressoLoop() {
  const t = useTranslations("Home.steps");
  const { ref, playing, toggle, events } = useQuietVideo();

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
        {...events}
        className="aspect-video w-full object-cover md:aspect-[2/1]"
      >
        <source src="/espresso-loop-small.mp4" type="video/mp4" media="(max-width: 767px)" />
        <source src="/espresso-loop.mp4" type="video/mp4" />
      </video>
      <PlayButton running={playing} label={t(playing ? "pause" : "play")} onClick={() => toggle(playing)} />
    </div>
  );
}
