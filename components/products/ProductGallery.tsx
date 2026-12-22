"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

const VIDEO_FILE = /\.(mp4|webm|mov)$/i;
const VIDEO_POSTER = "/soprano-video-poster.jpg";

function Chevron({ direction }: { direction: "start" | "end" }) {
  return (
    <svg className="flip-rtl" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={direction === "start" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
    </svg>
  );
}

function PlayIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

/** Nothing of the video is downloaded, except its poster, before the visitor taps play. */
function GalleryVideo({ src }: { src: string }) {
  const t = useTranslations("ProductDetail");
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  return (
    <>
      <video
        ref={ref}
        src={src}
        poster={VIDEO_POSTER}
        preload="none"
        playsInline
        controls={started}
        className="h-full w-full bg-ink object-contain"
      />
      {!started && (
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            // A rejected play() leaves the native controls as the way to retry.
            ref.current?.play().catch(() => {});
          }}
          aria-label={t("playVideo")}
          className="absolute inset-0 flex cursor-pointer items-center justify-center"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-surface text-copper">
            <PlayIcon size={28} />
          </span>
        </button>
      )}
    </>
  );
}

export default function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const t = useTranslations("ProductDetail");
  const [current, setCurrent] = useState(0);

  // Photos first, videos last, whatever the order in the catalogue.
  const media = [...images.filter((s) => !VIDEO_FILE.test(s)), ...images.filter((s) => VIDEO_FILE.test(s))];
  const src = media[current];
  const step = (by: number) => setCurrent((i) => (i + by + media.length) % media.length);
  const arrow =
    "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-ink";

  return (
    <section aria-label={t("gallery", { name })}>
      <div className="relative aspect-square overflow-hidden rounded-xl border border-line bg-sand">
        {VIDEO_FILE.test(src) ? (
          <GalleryVideo src={src} />
        ) : (
          <Image
            key={src}
            src={src}
            alt={t("imageAlt", { name, n: current + 1 })}
            fill
            sizes="(min-width: 1152px) 34rem, (min-width: 768px) 50vw, 100vw"
            loading="eager"
            fetchPriority={current === 0 ? "high" : "auto"}
            className="object-cover"
          />
        )}
        {media.length > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label={t("previous")} className={`${arrow} start-3`}>
              <Chevron direction="start" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label={t("next")} className={`${arrow} end-3`}>
              <Chevron direction="end" />
            </button>
          </>
        )}
      </div>

      {media.length > 1 && (
        <ul className="mt-3 flex gap-3">
          {media.map((item, i) => {
            const video = VIDEO_FILE.test(item);
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={video ? t("showVideo") : t("showImage", { n: i + 1 })}
                  aria-current={i === current}
                  className={`relative block size-20 cursor-pointer overflow-hidden rounded-lg border bg-sand ${
                    i === current ? "border-copper ring-1 ring-copper" : "border-line hover:border-ink"
                  }`}
                >
                  {video ? (
                    <span className="flex h-full items-center justify-center text-ink">
                      <PlayIcon size={24} />
                    </span>
                  ) : (
                    <Image src={item} alt="" fill sizes="80px" className="object-cover" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
