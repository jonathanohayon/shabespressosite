import Image from "next/image";
import { Link } from "@/lib/navigation";
import { getTranslations } from "next-intl/server";

export default async function Footer() {
  const t = await getTranslations("Footer");
  const tNav = await getTranslations("Nav");

  return (
    <footer className="bg-[#1c0f08] border-t border-[rgba(196,82,26,0.2)] pt-16 pb-8">
      <div className="max-w-6xl mx-auto px-6">

        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12">
          <div>
            <Image src="/logo.png" alt="Shabespresso" width={160} height={60} className="h-12 w-auto object-contain mb-4" />
            <p className="text-[#b8906a] text-sm leading-relaxed">{t("tagline")}</p>
          </div>

          <div>
            <p className="text-[#c4521a] text-xs tracking-widest uppercase mb-4">{t("navTitle")}</p>
            <div className="space-y-2">
              {([
                [tNav("home"),     "/"],
                [tNav("machines"), "/products"],
                [tNav("cart"),     "/cart"],
              ] as [string, "/"][] ).map(([label, href]) => (
                <div key={href}>
                  <Link href={href} className="text-[#b8906a] hover:text-[#e06830] text-sm transition-colors duration-300">
                    {label}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[#c4521a] text-xs tracking-widest uppercase mb-4">{t("contactTitle")}</p>
            <div className="space-y-2 text-[#b8906a] text-sm">
              <p>{t("email")}</p>
              <p>{t("location")}</p>
              <div className="pt-2 space-y-1">
                <p className="text-[#f5e8d0]/40 text-xs">✦ Mahon Technologia VaHalacha Rav Alperin</p>
                <p className="text-[#f5e8d0]/40 text-xs">✦ Badatz Ohel Moshe</p>
                <p className="text-[#f5e8d0]/40 text-xs">✦ Tsomet</p>
              </div>
            </div>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-transparent via-[#c4521a]/20 to-transparent mb-8" />

        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-[#b8906a] text-xs">
          <p>© {new Date().getFullYear()} {t("copyright")}</p>
          <p className="font-[family-name:var(--font-playfair)] text-[#c4521a]/50 italic">{t("tagline_he")}</p>
        </div>
      </div>
    </footer>
  );
}
