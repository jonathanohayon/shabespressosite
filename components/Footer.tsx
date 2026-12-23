import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { PickupLink } from "@/components/pickup/PickupList";
import { Link } from "@/lib/navigation";
import { CONTACT_EMAIL, PHONE, SOCIAL_LINKS, WHATSAPP_URL } from "@/components/info/contact";

const linkClass = "inline-flex min-h-11 items-center text-muted transition-colors hover:text-copper md:min-h-9";

export default async function Footer() {
  const t = await getTranslations("Footer");
  const tNav = await getTranslations("Nav");

  const shop = [
    { href: "/", label: tNav("home") },
    { href: "/products", label: tNav("machines") },
    { href: "/cart", label: tNav("cart") },
  ];
  const info = [
    { href: "/shipping-returns", label: t("shippingReturns") },
    { href: "/shipping-returns#cancel", label: t("cancelOrder") },
    { href: "/faq", label: tNav("faq") },
    { href: "/certificates", label: t("certificates") },
    { href: "/contact", label: tNav("contact") },
    { href: "/about", label: t("about") },
    { href: "/privacy", label: t("privacy") },
  ];

  return (
    <footer className="border-t border-line bg-sand">
      {/* The last column holds the e-mail address, which cannot wrap. */}
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:grid-cols-[3fr_2fr_3fr_12.5rem] md:py-16 lg:grid-cols-4">
        <div className="col-span-2 md:col-span-1">
          <Image src="/logo.png" alt="Shabespresso" width={1366} height={768} sizes="150px" className="h-14 w-[148px] object-cover" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{t("tagline")}</p>
        </div>

        {[{ title: t("shopTitle"), links: shop }, { title: t("infoTitle"), links: info }].map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2 className="mb-2 font-semibold text-ink">{title}</h2>
            <ul className="text-sm">
              {links.map(({ href, label }) => (
                <li key={href}><Link href={href} className={linkClass}>{label}</Link></li>
              ))}
              {links === info && <li className="empty:hidden"><PickupLink className={linkClass} /></li>}
            </ul>
          </nav>
        ))}

        <div className="col-span-2 md:col-span-1">
          <h2 className="mb-2 font-semibold text-ink">{t("contactTitle")}</h2>
          <address className="flex flex-col items-start text-sm not-italic text-muted">
            <span className="py-2">{t("address")}</span>
            <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}><bdi>{CONTACT_EMAIL}</bdi></a>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>WhatsApp</a>
            <a href={PHONE.href} className={linkClass}><bdi dir="ltr">{PHONE.display}</bdi></a>
            <span className="flex gap-5">
              {SOCIAL_LINKS.map(({ name, href }) => (
                <a key={name} href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>{name}</a>
              ))}
            </span>
          </address>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="container-page py-5 text-sm text-muted">© {new Date().getFullYear()} {t("copyright")}</p>
      </div>
    </footer>
  );
}
