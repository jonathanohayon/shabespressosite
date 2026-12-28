"use client";

import { Link } from "@/lib/navigation";
import { useEffect, useRef, useState } from "react";
import PickupDetails from "@/components/pickup/PickupDetails";
import { useCart } from "@/context/CartContext";
import { useCatalog } from "@/context/CatalogContext";
import { pointById } from "@/lib/pickup";
import { useTranslations } from "next-intl";
import {
  confirmPayment,
  handoverText,
  type Confirmation,
} from "@/lib/payment/checkout-client";
import { confirmFree } from "@/lib/payment/free-client";
import { confirmPayPal } from "@/lib/payment/paypal-client";

export default function SuccessPage() {
  const { clearCart } = useCart();
  const { pickupPoints } = useCatalog();
  const t = useTranslations("Success");
  const [free, setFree] = useState(false);
  const [result, setResult] = useState<Confirmation | null>(null);
  const screen = result?.screen ?? null;
  const started = useRef(false);
  const cleared = useRef(false);

  useEffect(() => {
    // Hyp redirects inside the payment iframe: continue in the whole window.
    if (window.top && window.top !== window.self) {
      window.top.location.href = window.location.href;
      return;
    }
    if (started.current) return;
    started.current = true;
    // The raw query string: Hyp's signature depends on order and duplicates.
    const query = window.location.search.slice(1);
    const params = new URLSearchParams(query);
    const paypal = params.get("paypal");
    const freeOrder = params.get("free");
    (paypal ? confirmPayPal(paypal) : freeOrder ? confirmFree(freeOrder) : confirmPayment(query)).then((answer) => {
      setFree(freeOrder !== null);
      setResult(answer);
    });
  }, []);

  const confirmed = screen === "confirmed" || screen === "confirmed_follow_up";
  useEffect(() => {
    // Once only: clearCart is a new function after every cart change.
    if (!confirmed || cleared.current) return;
    cleared.current = true;
    clearCart();
  }, [confirmed, clearCart]);

  if (screen === null) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="text-6xl mb-6 animate-pulse">⏳</div>
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#1c0f08] mb-4">
          {t("verifying")}
        </h1>
      </div>
    );
  }

  const view = confirmed
    ? {
        icon: t("icon"),
        title: t("title"),
        // The usual text promises a confirmation e-mail, so it is not shown with
        // the notice that something could not be sent.
        desc: screen === "confirmed" ? t("desc") : t("followUp"),
        hint: handoverText(t, result?.pickupCity),
        href: "/",
        link: t("back"),
      }
    : screen === "not_completed"
      ? {
          icon: "❌",
          title: t("notCompletedTitle"),
          desc: t("notCompletedDesc"),
          hint: t("notCompletedHint"),
          href: "/cart",
          link: t("backToCart"),
        }
      : screen === "not_confirmed"
        ? {
            icon: "❌",
            title: t("notConfirmedTitle"),
            // Nothing was to pay for a free order: no word about the card.
            desc: t(free ? "notConfirmedFree" : "notConfirmedDesc"),
            hint: free ? "" : t("notConfirmedHint"),
            href: "/cart",
            link: t("backToCart"),
          }
        : {
            icon: "☕",
            title: t("nothingTitle"),
            desc: t("nothingDesc"),
            hint: "",
            href: "/",
            link: t("back"),
          };

  return (
    <div className="max-w-2xl mx-auto px-4 py-24 text-center">
      <div className="text-6xl mb-6">{view.icon}</div>
      <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-4">
        {view.title}
      </h1>
      <p className="text-[#7a5c45] mb-2">{view.desc}</p>
      <p className="text-[#9a7255] text-sm mb-10">{view.hint}</p>
      {confirmed && (
        <PickupDetails
          point={pointById(pickupPoints, result?.pickupCityId)}
          className="mx-auto mb-10 max-w-md rounded-xl border border-line bg-surface p-6"
        />
      )}
      <Link
        href={view.href}
        className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase"
      >
        {view.link}
      </Link>
    </div>
  );
}
