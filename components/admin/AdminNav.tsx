"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { adminRequest } from "./api";

const LINKS = [
  { href: "/admin", label: "Tableau de bord" },
  { href: "/admin/marketing", label: "Analyse marketing" },
  { href: "/admin/commandes", label: "Commandes" },
  { href: "/admin/produits", label: "Produits & prix" },
  { href: "/admin/coupons", label: "Coupons" },
  { href: "/admin/reglages", label: "Réglages" },
];

/** Left menu on desktop, top bar with a drop-down on small screens. */
export default function AdminNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  return (
    <header className="border-b border-line bg-surface lg:border-r lg:border-b-0">
      {/* The panel is as tall as the page; the menu inside it stays in view. */}
      <div className="lg:sticky lg:top-0">
      <div className="flex h-14 items-center justify-between px-4 sm:px-6 lg:h-auto lg:px-6 lg:pt-8 lg:pb-6">
        <Link href="/admin" className="font-semibold tracking-tight">
          Shabespresso
        </Link>
        <button
          type="button"
          className="btn btn-quiet lg:hidden"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? "Fermer" : "Menu"}
        </button>
      </div>
      <nav id="admin-menu" aria-label="Administration" className={`${open ? "block" : "hidden"} px-3 pb-4 lg:block`}>
        <ul className="space-y-1">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active(href) ? "page" : undefined}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 text-muted hover:bg-sand hover:text-ink aria-[current=page]:bg-sand aria-[current=page]:font-semibold aria-[current=page]:text-ink"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            onClick={async () => {
              const { status } = await adminRequest("logout", "POST");
              if (status === 204) window.location.assign("/admin/login");
              else setFailed(true);
            }}
            className="flex min-h-11 w-full items-center rounded-lg px-3 text-muted hover:bg-sand hover:text-ink">
            Déconnexion
          </button>
          {failed && <p role="alert" className="px-3 text-sm text-danger">La déconnexion a échoué. Réessayez.</p>}
        </div>
      </nav>
      </div>
    </header>
  );
}
