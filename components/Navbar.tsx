"use client";

import Image from "next/image";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/navigation";
import { CurrencyButtons, CurrencySelect } from "@/components/currency/CurrencySelect";
import { useCart } from "@/context/CartContext";
import { routing } from "@/i18n/routing";
import { WHATSAPP_URL } from "@/components/info/contact";

const LANGUAGES: Record<string, { short: string; name: string }> = {
  fr: { short: "FR", name: "Français" },
  en: { short: "EN", name: "English" },
  he: { short: "עב", name: "עברית" },
};

const LINKS = [
  { href: "/products", key: "machines" },
  { href: "/faq", key: "faq" },
  { href: "/contact", key: "contact" },
] as const;

/** Sticky and in normal flow: pages need no top padding to clear it. */
export default function Navbar() {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const pathname = usePathname();
  const { totalItems } = useCart();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper">
      <div className="container-page flex h-[68px] items-center justify-between gap-4 max-[360px]:gap-2">
        <Link href="/" onClick={close} className="shrink-0">
          {/* The file has wide empty margins: object-cover crops them. */}
          <Image src="/logo.png" alt="Shabespresso" width={1366} height={768} sizes="150px" priority
            className="h-14 w-[148px] object-cover" />
        </Link>

        <div className="flex items-center gap-1 max-[360px]:gap-0 md:gap-6">
          <nav aria-label={t("mainNav")} className="hidden items-center gap-6 md:flex">
            {LINKS.map(({ href, key }) => (
              <Link key={href} href={href} aria-current={isCurrent(href) ? "page" : undefined}
                className="inline-flex min-h-11 items-center text-[0.95rem] text-ink transition-colors hover:text-copper aria-[current=page]:text-copper">
                {t(key)}
              </Link>
            ))}
          </nav>

          <nav aria-label={t("language")} className="hidden items-center border-s border-line ps-4 md:flex">
            {routing.locales.map((loc) => (
              <Link key={loc} href={pathname} locale={loc} lang={loc} hrefLang={loc}
                aria-label={`${LANGUAGES[loc].short}, ${LANGUAGES[loc].name}`}
                aria-current={loc === locale ? "true" : undefined}
                className="inline-flex min-h-11 min-w-9 items-center justify-center text-sm text-muted transition-colors hover:text-copper aria-[current=true]:font-semibold aria-[current=true]:text-ink">
                {LANGUAGES[loc].short}
              </Link>
            ))}
            <CurrencySelect className="inline-flex" />
          </nav>

          {/* For the shop's owner. Not the localised Link: the admin has no language. */}
          <NextLink href="/admin" prefetch={false} rel="nofollow" onClick={close} aria-label={t("admin")} title={t("admin")}
            className="inline-flex size-11 items-center justify-center text-ink transition-colors hover:text-copper md:-me-6">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
            </svg>
          </NextLink>

          <Link href="/cart" onClick={close} aria-label={t("cartLabel", { count: totalItems })}
            className="relative inline-flex size-11 items-center justify-center text-ink transition-colors hover:text-copper">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
              <path d="M5 8h14l1 12H4L5 8Z" />
              <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
            </svg>
            {totalItems > 0 && (
              <span aria-hidden="true" className="absolute end-0 top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-copper px-1 text-xs font-semibold text-white">
                {totalItems}
              </span>
            )}
          </Link>

          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu"
            aria-label={open ? t("closeMenu") : t("openMenu")}
            className="-me-2.5 inline-flex size-11 cursor-pointer items-center justify-center text-ink md:hidden">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
      </div>

      <div id="mobile-menu" hidden={!open}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-68px)] overflow-y-auto border-y border-line bg-paper md:hidden">
        <div className="container-page py-3">
          <nav aria-label={t("mainNav")}>
            {LINKS.map(({ href, key }) => (
              <Link key={href} href={href} onClick={close} aria-current={isCurrent(href) ? "page" : undefined}
                className="flex min-h-12 items-center border-b border-line text-lg text-ink aria-[current=page]:text-copper">
                {t(key)}
              </Link>
            ))}
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" onClick={close}
              className="flex min-h-12 items-center border-b border-line text-lg text-ink">
              WhatsApp
            </a>
          </nav>
          <nav aria-label={t("language")} className="flex gap-2 pt-3">
            {routing.locales.map((loc) => (
              <Link key={loc} href={pathname} locale={loc} lang={loc} hrefLang={loc} onClick={close}
                aria-current={loc === locale ? "true" : undefined}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line text-muted aria-[current=true]:border-ink aria-[current=true]:font-semibold aria-[current=true]:text-ink">
                {LANGUAGES[loc].name}
              </Link>
            ))}
          </nav>
          <CurrencyButtons />
        </div>
      </div>
    </header>
  );
}
