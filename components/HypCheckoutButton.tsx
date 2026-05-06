"use client";

import { useState } from "react";
import { useCart } from "@/context/CartContext";
import { useLocale } from "next-intl";

export default function HypCheckoutButton({ className }: { className?: string }) {
  const { items } = useCart();
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const total = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);

  async function handlePay() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/hyp/create-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, locale, total }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error || "Erreur de paiement");
      }
    } catch {
      setError("Erreur réseau");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full">
      <button
        onClick={handlePay}
        disabled={loading || items.length === 0}
        className={`w-full py-5 rounded-full text-sm tracking-widest uppercase font-bold transition-all duration-500 btn-gold disabled:opacity-50 disabled:cursor-not-allowed ${className ?? ""}`}
      >
        {loading ? "Redirection…" : "Payer maintenant"}
      </button>
      {error && <p className="text-red-500 text-xs text-center mt-2">{error}</p>}
    </div>
  );
}
