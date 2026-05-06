"use client";

import Image from "next/image";
import { Link, useRouter, usePathname } from "@/lib/navigation";
import { useCart } from "@/context/CartContext";
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from "framer-motion";
import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { routing } from "@/i18n/routing";

const localeLabels: Record<string, string> = { fr: "FR", en: "EN", he: "HE" };

export default function Navbar() {
  const { totalItems } = useCart();
  const [scrolled, setScrolled] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { scrollY } = useScroll();
  const t = useTranslations("Nav");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 50));

  function switchLocale(next: string) {
    router.replace(pathname, { locale: next });
    setLangOpen(false);
  }

  const navLinks = [
    { href: "/" as const, label: t("home") },
    { href: "/products" as const, label: t("machines") },
  ];

  return (
    <>
      <motion.nav
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-500"
        style={{
          background: scrolled || menuOpen ? "rgba(255,255,255,0.97)" : "rgba(255,255,255,0.85)",
          backdropFilter: "blur(20px)",
          borderBottom: scrolled ? "1px solid rgba(196,82,26,0.12)" : "1px solid rgba(196,82,26,0.06)",
          boxShadow: scrolled ? "0 2px 24px rgba(196,82,26,0.07)" : "none",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-1 flex items-center justify-between">
          <Link href="/" className="flex items-center" onClick={() => setMenuOpen(false)}>
            <Image src="/logo.png" alt="Shabespresso" width={400} height={150} className="h-16 sm:h-20 w-auto object-contain" priority />
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-6">
            {navLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="text-[#7a5c45] hover:text-[#c4521a] text-sm tracking-widest uppercase transition-colors duration-300 relative group"
              >
                {label}
                <span className="absolute -bottom-1 left-0 w-0 group-hover:w-full h-px bg-[#c4521a] transition-all duration-300" />
              </Link>
            ))}

            <Link href="/cart" className="relative">
              <motion.div
                whileHover={{ scale: 1.05 }}
                className="flex items-center gap-2 border border-[#c4521a]/30 hover:border-[#c4521a]/60 text-[#c4521a] text-sm tracking-widest uppercase px-4 py-2 rounded-full transition-all duration-300 hover:bg-[#c4521a]/5"
              >
                <span>{t("cart")}</span>
                {totalItems > 0 && (
                  <motion.span key={totalItems} initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="bg-[#c4521a] text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                    {totalItems}
                  </motion.span>
                )}
              </motion.div>
            </Link>

            <div className="relative">
              <button
                onClick={() => setLangOpen((o) => !o)}
                className="flex items-center gap-1 text-[#7a5c45] hover:text-[#c4521a] text-xs tracking-widest uppercase border border-[rgba(196,82,26,0.2)] hover:border-[#c4521a]/50 px-3 py-2 rounded-full transition-all duration-300"
              >
                {localeLabels[locale]}
                <span className="text-[10px] opacity-60">▾</span>
              </button>
              {langOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className="absolute right-0 mt-2 bg-white border border-[rgba(196,82,26,0.12)] rounded-xl shadow-lg overflow-hidden py-1 min-w-[80px]"
                >
                  {routing.locales.map((loc) => (
                    <button key={loc} onClick={() => switchLocale(loc)}
                      className={`w-full text-left px-4 py-2 text-xs tracking-widest uppercase transition-colors duration-200 ${
                        loc === locale ? "text-[#c4521a] font-bold" : "text-[#7a5c45] hover:text-[#c4521a]"
                      }`}>
                      {localeLabels[loc]}
                    </button>
                  ))}
                </motion.div>
              )}
            </div>
          </div>

          {/* Mobile right side */}
          <div className="flex md:hidden items-center gap-3">
            <Link href="/cart" className="relative flex items-center gap-1 text-[#c4521a]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/>
                <path d="M16 10a4 4 0 01-8 0"/>
              </svg>
              {totalItems > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#c4521a] text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {totalItems}
                </span>
              )}
            </Link>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex flex-col justify-center items-center w-9 h-9 gap-1.5"
              aria-label="Menu"
            >
              <motion.span animate={{ rotate: menuOpen ? 45 : 0, y: menuOpen ? 8 : 0 }} className="block w-6 h-0.5 bg-[#1c0f08] origin-center transition-all" />
              <motion.span animate={{ opacity: menuOpen ? 0 : 1 }} className="block w-6 h-0.5 bg-[#1c0f08]" />
              <motion.span animate={{ rotate: menuOpen ? -45 : 0, y: menuOpen ? -8 : 0 }} className="block w-6 h-0.5 bg-[#1c0f08] origin-center transition-all" />
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="md:hidden overflow-hidden border-t border-[rgba(196,82,26,0.08)]"
            >
              <div className="px-6 py-4 flex flex-col gap-4">
                {navLinks.map(({ href, label }) => (
                  <Link key={href} href={href} onClick={() => setMenuOpen(false)}
                    className="text-[#1c0f08] text-base tracking-widest uppercase py-2 border-b border-[rgba(196,82,26,0.06)]">
                    {label}
                  </Link>
                ))}
                <div className="flex gap-2 pt-1">
                  {routing.locales.map((loc) => (
                    <button key={loc} onClick={() => { switchLocale(loc); setMenuOpen(false); }}
                      className={`px-4 py-1.5 rounded-full text-xs tracking-widest uppercase border transition-all duration-200 ${
                        loc === locale
                          ? "border-[#c4521a] text-[#c4521a] font-bold"
                          : "border-[rgba(196,82,26,0.2)] text-[#7a5c45]"
                      }`}>
                      {localeLabels[loc]}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>
    </>
  );
}
