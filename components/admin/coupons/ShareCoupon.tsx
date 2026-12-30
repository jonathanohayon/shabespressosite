"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/config/locales";
import { couponLink } from "@/lib/coupons/link";
import type { Coupon } from "@/lib/coupons/types";
import { shareMessage, shareNote, type SharedMachine } from "./coupon";

const LANGUAGES: [Locale, string][] = [["fr", "Français"], ["en", "Anglais"], ["he", "Hébreu"]];

type Props = { coupon: Coupon; machines: SharedMachine[]; origin: string; today: string; onClose: () => void };

/** Mount it to open it. */
export default function ShareCoupon({ coupon, machines, origin, today, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const address = useRef<HTMLAnchorElement>(null);
  const id = useId();
  const choices = machines.filter((m) => m.available && (coupon.productId === null || m.id === coupon.productId));
  const [slug, setSlug] = useState(choices[0]?.slug ?? "");
  const [locale, setLocale] = useState<Locale>("fr");
  /** The link that was copied: another choice makes the button say "Copier" again. */
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const machine = choices.find((m) => m.slug === slug);
  const link = machine && couponLink(origin, locale, machine.slug, coupon.code);
  const note = machine && shareNote(coupon, machine, today);

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
    } catch {
      // Refused by the browser: the link is ready to copy by hand.
      if (address.current) window.getSelection()?.selectAllChildren(address.current);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl bg-surface p-6 text-ink backdrop:bg-ink/50"
    >
      <h2 id={id} className="text-lg font-semibold break-words">Partager {coupon.code}</h2>
      {!machine || !link ? (
        <p className="mt-3">Aucune machine concernée par ce coupon n’est en vente pour l’instant.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">Le lien ouvre la page de la machine. Le code s’applique tout seul dans le panier.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm">Machine</span>
              <select value={slug} onChange={(e) => setSlug(e.target.value)} className="field mt-1">
                {choices.map((m) => <option key={m.id} value={m.slug}>{m.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-sm">Langue de l’acheteur</span>
              <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)} className="field mt-1">
                {LANGUAGES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-4 text-sm">Lien (cliquez pour l’essayer)</p>
          <a ref={address} href={link} target="_blank" rel="noopener noreferrer" dir="ltr" className="mt-1 block text-sm break-all underline underline-offset-4">{link}</a>
          {note && <p role="note" className="mt-3 border-l-2 border-danger pl-3 text-sm"><strong className="font-semibold text-danger">Attention. </strong>{note}</p>}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(shareMessage(coupon, machine.name, locale, link))}`} target="_blank" rel="noopener noreferrer" className="btn btn-main">
              Envoyer par WhatsApp
            </a>
            <button type="button" onClick={copy} className="btn btn-quiet"><span aria-live="polite">{copied === link ? "Lien copié" : "Copier le lien"}</span></button>
          </div>
        </>
      )}
      <button type="button" onClick={onClose} className="btn btn-quiet mt-3 w-full">Fermer</button>
    </dialog>
  );
}
