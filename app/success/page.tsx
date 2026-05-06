"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCart } from "@/context/CartContext";

export default function SuccessPage() {
  const { clearCart } = useCart();

  useEffect(() => {
    clearCart();
  }, [clearCart]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-24 text-center">
      <div className="text-6xl mb-6">✅</div>
      <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold mb-4">
        Commande confirmée !
      </h1>
      <p className="text-stone-600 mb-2">
        Merci pour votre achat. Vous recevrez un email de confirmation.
      </p>
      <p className="text-stone-500 text-sm mb-10">
        Livraison sous 5 jours en Israël · International calculé à la commande
      </p>
      <Link
        href="/"
        className="inline-block bg-stone-900 hover:bg-[#c4521a] text-white font-semibold px-8 py-3 rounded-full transition-colors"
      >
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}
