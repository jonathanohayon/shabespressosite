import Image from "next/image";
import { getTranslations } from "next-intl/server";
import PaymentMethods from "@/components/payment/PaymentMethods";
import { Link } from "@/lib/navigation";
import HeroVideo from "./HeroVideo";

/** Each line leads to the section that backs it up. */
const HIGHLIGHTS = [
  {
    key: "shabbat",
    href: "#shabbat",
    // Two candles.
    icon: "M8 21v-9M16 21v-9M5.5 21h13M8 3.5c1.6 1.8 1.6 4.3 0 5-1.6-.7-1.6-3.2 0-5ZM16 3.5c1.6 1.8 1.6 4.3 0 5-1.6-.7-1.6-3.2 0-5Z",
  },
  {
    key: "kashrut",
    href: "#certificates",
    // A certificate with its tick.
    icon: "M6 3h12v18H6zM9 7.5h6M9 11h6M9.5 16l1.8 1.8 3.2-3.3",
  },
  {
    key: "coffee",
    href: "#machines",
    // A steaming cup.
    icon: "M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c-1 1.2 1 2 0 3.3M12.5 3.5c-1 1.2 1 2 0 3.3",
  },
] as const;

/** The seals of the certificates. The machines each one covers are in its alt text and in the "kashrut" line. */
const SEALS = [
  { key: "badatz", src: "/seals/badatz-ohel-moshe.webp" },
  { key: "tsomet", src: "/seals/tsomet.webp" },
] as const;

const delay = (i: number) => ({ "--delay": `${i * 90}ms` }) as React.CSSProperties;

export default async function Hero() {
  const t = await getTranslations("Home.hero");

  return (
    <section className="overflow-x-clip bg-night">
      <div className="container-page grid items-center gap-4 pt-6 pb-6 md:grid-cols-[5fr_6fr] md:gap-12 md:py-10 lg:gap-16">
        <div>
          <ul className="hero-rise mb-4 flex gap-5 md:mb-6">
            {SEALS.map(({ key, src }) => (
              <li key={key}>
                <Link href="/certificates" className="block">
                  <Image src={src} alt={`${t(`seals.${key}.name`)}: ${t(`seals.${key}.machines`)}`} width={80} height={80} loading="eager" className="size-16 md:size-20" />
                </Link>
              </li>
            ))}
          </ul>
          {/* Moves but never fades: large text counts as content on screen. */}
          <h1 className="hero-slide font-display text-4xl font-semibold leading-[1.12] text-balance text-paper sm:text-5xl lg:text-6xl">
            {t("title")}
          </h1>
          <p className="hero-rise mt-3 max-w-md leading-relaxed text-line max-lg:min-h-[3lh] md:mt-5 md:text-lg" style={delay(1)}>
            {t("text")}
          </p>
          <ul className="mt-3 max-w-md md:mt-6">
            {HIGHLIGHTS.map(({ key, href, icon }, i) => (
              <li key={key} className="hero-rise" style={delay(i + 2)}>
                <a href={href} className="group flex min-h-11 items-start gap-3.5 py-2 text-paper">
                  <svg
                    aria-hidden="true"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mt-0.5 shrink-0"
                  >
                    <path d={icon} />
                  </svg>
                  <span>
                    <span className="block font-semibold underline-offset-4 group-hover:underline">
                      {t(`highlights.${key}.title`)}
                    </span>
                    {/* Lines kept here and above on small screens: a late font must not move the photo. */}
                    <span
                      className={`block text-sm leading-snug text-balance text-line ${key === "shabbat" ? "" : "max-md:min-h-[2lh]"}`}
                    >
                      {t(`highlights.${key}.text`)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <Link href="/products" className="btn-primary hero-rise mt-4 md:mt-7" style={delay(5)}>
            {t("cta")}
          </Link>
          <div className="hero-rise" style={delay(6)}>
            <PaymentMethods className="mt-4" />
          </div>
        </div>
        {/* LCP element: preloaded, and visible from the first paint.
            Edge to edge on phones. The Soprano in front, the Tenor and the Baryton behind it;
            then the Soprano at work, in a video. */}
        <div className="hero-drift -mx-5 md:mx-0">
          <HeroVideo>
            <Image
              src="/hero-range.jpg"
              alt={t("imageAlt")}
              width={1536}
              height={1536}
              preload
              fetchPriority="high"
              sizes="(min-width: 1152px) 560px, (min-width: 768px) 52vw, 100vw"
              className="photo-fade hero-settle mx-auto h-auto w-full max-w-xl"
            />
          </HeroVideo>
        </div>
      </div>
    </section>
  );
}
