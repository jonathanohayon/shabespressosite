"use client";

import { useCart } from "@/context/CartContext";
import { Link } from "@/lib/navigation";
import Image from "next/image";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations } from "next-intl";
import HypCheckoutButton from "@/components/HypCheckoutButton";
import GooglePayButton from "@/components/GooglePayButton";

export default function CartPage() {
  const { items, totalPrice, removeItem, updateQty } = useCart();
  const t = useTranslations("Cart");

  function buildOrderEmail() {
    const lines = items.map(
      ({ product, quantity }) => `• ${product.name} x${quantity} — ₪${product.price * quantity}`
    );
    const body = `Bonjour,\n\nJe souhaite commander :\n\n${lines.join("\n")}\n\nTotal : ₪${totalPrice}\n\nMerci de me contacter pour finaliser la commande.`;
    return `mailto:jonathan@shabespresso.com?subject=Commande Shabespresso&body=${encodeURIComponent(body)}`;
  }

  function buildWhatsApp() {
    const lines = items.map(
      ({ product, quantity }) => `• ${product.name} x${quantity} — ₪${product.price * quantity}`
    );
    const msg = `Bonjour, je souhaite commander :\n\n${lines.join("\n")}\n\nTotal : ₪${totalPrice}`;
    return `https://wa.me/972000000000?text=${encodeURIComponent(msg)}`;
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center pt-24">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="text-center px-4"
        >
          <p className="text-6xl mb-8">☕</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-4">
            {t("emptyTitle")}
          </h1>
          <p className="text-[#7a5c45] mb-10">{t("emptyDesc")}</p>
          <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase">
            {t("seeMachines")}
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pt-24">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3">{t("tag")}</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-12">
            {t("title")}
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
                <div className="bg-[#faf7f4] rounded-xl w-20 h-20 relative flex-shrink-0 overflow-hidden border border-[rgba(196,82,26,0.08)]">
                  <Image src={product.image} alt={product.name} fill className="object-cover" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-[family-name:var(--font-playfair)] font-bold text-[#1c0f08] text-lg truncate">
                    {product.name}
                  </h3>
                  <p className="text-[#7a5c45] text-sm mt-1">₪{product.price} {t("perUnit")}</p>
                </div>

                <div className="flex items-center gap-3">
                  <button onClick={() => updateQty(product.id, quantity - 1)}
                    className="w-8 h-8 rounded-full border border-[rgba(196,82,26,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors">
                    −
                  </button>
                  <span className="text-[#1c0f08] font-medium w-6 text-center">{quantity}</span>
                  <button onClick={() => updateQty(product.id, quantity + 1)}
                    className="w-8 h-8 rounded-full border border-[rgba(196,82,26,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors">
                    +
                  </button>
                </div>

                <div className="text-right min-w-[90px]">
                  <p className="shimmer font-[family-name:var(--font-playfair)] font-bold text-xl">₪{product.price * quantity}</p>
                  <button onClick={() => removeItem(product.id)}
                    className="text-xs text-[#9a7255] hover:text-red-400 mt-1 transition-colors">
                    {t("remove")}
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="card-luxury rounded-2xl p-8"
        >
          <div className="flex justify-between items-center mb-2">
            <span className="text-[#7a5c45]">{t("subtotal")}</span>
            <span className="text-[#1c0f08]">₪{totalPrice}</span>
          </div>
          <div className="flex justify-between items-center mb-8">
            <span className="text-[#7a5c45] text-sm">{t("shipping")}</span>
            <span className="text-[#c4521a] text-sm">{t("shippingNote")}</span>
          </div>
          <div className="h-px bg-gradient-to-r from-transparent via-[#c4521a]/20 to-transparent mb-8" />
          <div className="flex justify-between items-center mb-8">
            <span className="text-[#1c0f08] font-bold text-lg">{t("total")}</span>
            <span className="shimmer font-[family-name:var(--font-playfair)] font-bold text-3xl">₪{totalPrice}</span>
          </div>

          <HypCheckoutButton />
          <div className="mt-3">
            <GooglePayButton />
          </div>
          <p className="text-[#9a7255] text-xs text-center mt-3 tracking-wide">
            Google Pay · Apple Pay · Carte — Paiement sécurisé
          </p>
          <div className="flex gap-3 mt-4">
            <a
              href={buildOrderEmail()}
              className="flex-1 py-3 rounded-full text-xs tracking-widest uppercase font-bold text-center block border border-[rgba(196,82,26,0.3)] text-[#c4521a] hover:bg-[#c4521a]/5 transition-all duration-300"
            >
              {t("orderByEmail")}
            </a>
            <a
              href={buildWhatsApp()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 rounded-full text-xs tracking-widest uppercase font-bold text-center block border border-[#25D366] text-[#25D366] hover:bg-[#25D366]/8 transition-all duration-300"
            >
              {t("orderByWhatsapp")}
            </a>
          </div>
          <p className="text-[#9a7255] text-xs text-center mt-3 tracking-wide">{t("orderNote")}</p>
        </motion.div>
      </div>
    </div>
  );
}
