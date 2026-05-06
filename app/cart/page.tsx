"use client";

import { useCart } from "@/context/CartContext";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import HypCheckoutButton from "@/components/HypCheckoutButton";

export default function CartPage() {
  const { items, totalPrice, removeItem, updateQty } = useCart();
  const [loading, setLoading] = useState(false);

  async function handleCheckout() {
    setLoading(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      alert("Erreur lors du paiement. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#fdf6ee] flex items-center justify-center pt-24">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="text-center px-4"
        >
          <p className="text-6xl mb-8">☕</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#2c1a0e] mb-4">
            Votre panier est vide
          </h1>
          <p className="text-[#9a7255] mb-10">Découvrez nos machines à espresso d&apos;exception.</p>
          <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase">
            Voir les machines
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf6ee] pt-24">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3">Récapitulatif</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#2c1a0e] mb-12">
            Votre panier
          </h1>
        </motion.div>

        <div className="space-y-4 mb-10">
          <AnimatePresence>
            {items.map(({ product, quantity }) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20, height: 0 }}
                transition={{ duration: 0.4 }}
                className="card-luxury rounded-2xl p-6 flex items-center gap-6"
              >
                <div className="bg-[#f5ede0] rounded-xl w-20 h-20 relative flex-shrink-0 overflow-hidden border border-[rgba(200,169,110,0.1)]">
                  <Image src={product.image} alt={product.name} fill className="object-cover" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-[family-name:var(--font-playfair)] font-bold text-[#2c1a0e] text-lg truncate">
                    {product.name}
                  </h3>
                  <p className="text-[#9a7255] text-sm mt-1">₪{product.price} / unité</p>
                </div>

                <div className="flex items-center gap-3">
                  <button onClick={() => updateQty(product.id, quantity - 1)}
                    className="w-8 h-8 rounded-full border border-[rgba(200,169,110,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors">
                    −
                  </button>
                  <span className="text-[#2c1a0e] font-medium w-6 text-center">{quantity}</span>
                  <button onClick={() => updateQty(product.id, quantity + 1)}
                    className="w-8 h-8 rounded-full border border-[rgba(200,169,110,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors">
                    +
                  </button>
                </div>

                <div className="text-right min-w-[90px]">
                  <p className="shimmer font-[family-name:var(--font-playfair)] font-bold text-xl">₪{product.price * quantity}</p>
                  <button onClick={() => removeItem(product.id)}
                    className="text-xs text-[#9a7255] hover:text-red-400 mt-1 transition-colors">
                    Supprimer
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Summary */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="card-luxury rounded-2xl p-8"
        >
          <div className="flex justify-between items-center mb-2">
            <span className="text-[#9a7255]">Sous-total</span>
            <span className="text-[#2c1a0e]">₪{totalPrice}</span>
          </div>
          <div className="flex justify-between items-center mb-8">
            <span className="text-[#9a7255] text-sm">Livraison</span>
            <span className="text-[#c4521a] text-sm">Calculée à la commande</span>
          </div>
          <div className="h-px bg-gradient-to-r from-transparent via-[#c4521a]/20 to-transparent mb-8" />
          <div className="flex justify-between items-center mb-8">
            <span className="text-[#2c1a0e] font-bold text-lg">Total</span>
            <span className="shimmer font-[family-name:var(--font-playfair)] font-bold text-3xl">₪{totalPrice}</span>
          </div>

          <HypCheckoutButton />
          <p className="text-[#9a7255] text-xs text-center mt-4 tracking-wide">
            Paiement 100% sécurisé · Google Pay · Apple Pay · Carte
          </p>
        </motion.div>
      </div>
    </div>
  );
}
