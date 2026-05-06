"use client";

import { useParams } from "next/navigation";
import { getProductBySlug } from "@/lib/products";
import { useCart } from "@/context/CartContext";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { motion } from "framer-motion";
import { useState } from "react";

export default function ProductPage() {
  const params = useParams();
  const product = getProductBySlug(params.slug as string);
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  if (!product) return notFound();

  function handleAdd() {
    addItem(product!);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  }

  const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);

  return (
    <div className="min-h-screen bg-[#fdf6ee] pt-24">
      <div className="max-w-5xl mx-auto px-6 py-16">

        {/* Back */}
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}>
          <Link href="/products" className="text-[#9a7255] hover:text-[#c4521a] text-sm tracking-widest uppercase flex items-center gap-2 mb-12 transition-colors duration-300 group">
            <span className="group-hover:-translate-x-1 transition-transform duration-300">←</span>
            Retour aux machines
          </Link>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-16 items-start">

          {/* Image */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
          >
            <div className="relative rounded-2xl overflow-hidden aspect-square bg-[#ffffff] border border-[rgba(200,169,110,0.12)]">
              <Image src={product.image} alt={product.name} fill className="object-cover" priority />
              <div className="absolute inset-0 bg-gradient-to-t from-[#fdf6ee]/40 to-transparent" />
              {discount > 0 && (
                <div className="absolute top-5 right-5 bg-[#c4521a] text-[#fdf6ee] text-xs font-bold px-3 py-1.5 rounded-full">
                  -{discount}%
                </div>
              )}
            </div>
          </motion.div>

          {/* Info */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="space-y-8"
          >
            <div>
              <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3">Shabespresso by Aromesso</p>
              <h1 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#2c1a0e] leading-tight mb-4">
                {product.name}
              </h1>
              <div className="flex items-baseline gap-4">
                <span className="shimmer font-[family-name:var(--font-playfair)] text-4xl font-bold">₪{product.price}</span>
                {product.originalPrice > product.price && (
                  <span className="text-[#9a7255] line-through text-xl">₪{product.originalPrice}</span>
                )}
              </div>
            </div>

            <div className="h-px bg-gradient-to-r from-[#c4521a]/30 via-[#c4521a]/10 to-transparent" />

            <p className="text-[#9a7255] leading-relaxed">{product.longDescription}</p>

            {/* Features */}
            <ul className="space-y-3">
              {product.features.map((f, i) => (
                <motion.li
                  key={f}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.06, duration: 0.5 }}
                  className="flex items-start gap-3 text-sm text-[#2c1a0e]/80"
                >
                  <span className="text-[#c4521a] mt-0.5 flex-shrink-0">✦</span>
                  {f}
                </motion.li>
              ))}
            </ul>

            {/* CTA */}
            <motion.button
              onClick={handleAdd}
              whileTap={{ scale: 0.97 }}
              className={`w-full py-5 rounded-full text-sm tracking-widest uppercase font-bold transition-all duration-500 ${
                added
                  ? "bg-emerald-600 text-white"
                  : "btn-gold text-[#fdf6ee]"
              }`}
            >
              {added ? "✓ Ajouté au panier" : "Ajouter au panier"}
            </motion.button>

            <p className="text-[#9a7255] text-xs text-center tracking-wide">
              Livraison 5 jours en Israël · International disponible · Garantie 12 mois
            </p>
          </motion.div>
        </div>

        {/* Specs */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="mt-24"
        >
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3 text-center">Technique</p>
          <h2 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#2c1a0e] mb-10 text-center">
            Caractéristiques
          </h2>
          <div className="card-luxury rounded-2xl overflow-hidden">
            {product.specs.map(({ label, value }, i) => (
              <div
                key={label}
                className={`flex justify-between items-center px-8 py-5 ${i !== product.specs.length - 1 ? "border-b border-[rgba(200,169,110,0.08)]" : ""}`}
              >
                <span className="text-[#9a7255] text-sm tracking-wide">{label}</span>
                <span className="text-[#2c1a0e] font-medium text-sm">{value}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
