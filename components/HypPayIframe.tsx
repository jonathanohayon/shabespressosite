"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/context/CartContext";
import { useLocale } from "next-intl";
import type { Customer, ShippingChoice } from "@/lib/hyp";

type Props = {
  total: number;
  customer: Customer;
  shipping: ShippingChoice;
};

export default function HypPayIframe({ total, customer, shipping }: Props) {
  const { items } = useCart();
  const locale = useLocale();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    iframeRef.current?.setAttribute("allowpaymentrequest", "true");
  }, [url]);

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    (async () => {
      try {
        try {
          localStorage.setItem(
            "shabespresso:pending-order",
            JSON.stringify({ items, customer, shipping, total, locale }),
          );
        } catch {}
        const res = await fetch("/api/hyp/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, locale, total, customer, shipping }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.url) setUrl(data.url);
        else setError(data.error || "Erreur de paiement");
      } catch {
        if (!cancelled) setError("Erreur réseau");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [items, locale, total, customer, shipping]);

  if (loading) {
    return (
      <div className="w-full h-[720px] rounded-2xl border border-[rgba(196,82,26,0.15)] flex items-center justify-center bg-[#faf7f4]">
        <p className="text-[#7a5c45] text-sm tracking-widest uppercase animate-pulse">
          Chargement du paiement sécurisé…
        </p>
      </div>
    );
  }

  if (error || !url) {
    return (
      <p className="text-red-500 text-sm text-center py-6">
        {error || "Impossible d'initialiser le paiement"}
      </p>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      src={url}
      title="Paiement Hyp"
      allow="payment"
      className="w-full h-[720px] rounded-2xl border border-[rgba(196,82,26,0.15)] bg-white"
    />
  );
}
