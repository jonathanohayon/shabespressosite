"use client";

import { useParams } from "next/navigation";
import { getProductBySlug } from "@/lib/products";
import { useCart } from "@/context/CartContext";
import { Link } from "@/lib/navigation";
import { notFound } from "next/navigation";
import ProductCarousel from "@/components/ProductCarousel";
import { motion } from "framer-motion";
import { useState } from "react";
import { useTranslations } from "next-intl";

export default function ProductPage() {
  const params = useParams();
  const product = getProductBySlug(params.slug as string);
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const t = useTranslations("ProductDetail");

  if (!product) return notFound();

  function handleAdd() {
    addItem(product!);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  }

  const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);

  return (
    <div className="min-h-screen bg-white pt-20 sm:pt-24">
      <div className="max-w-5xl mx-auto px-6 py-16">

        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}>
          <Link href="/products" className="text-[#7a5c45] hover:text-[#c4521a] text-sm tracking-widest uppercase flex items-center gap-2 mb-12 transition-colors duration-300 group">
            <span className="group-hover:-translate-x-1 transition-transform duration-300">←</span>
            {t("back")}
          </Link>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-16 items-start">

          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
          >
            <ProductCarousel images={product.images} name={product.name} discount={discount} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="space-y-8"
          >
            <div>
              <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3">{t("brand")}</p>
              <h1 className="font-[family-name:var(--font-playfair)] text-3xl md:text-5xl font-bold text-[#1c0f08] leading-tight mb-4">
                {product.name}
              </h1>
              <div className="flex items-baseline gap-4">
                <span className="shimmer font-[family-name:var(--font-playfair)] text-4xl font-bold">₪{product.price}</span>
                {product.originalPrice > product.price && (
                  <span className="text-[#9a7255] line-through text-xl">₪{product.originalPrice}</span>
                )}
              </div>
            </div>

            <div className="h-px bg-gradient-to-r from-[#c4521a]/20 via-[#c4521a]/08 to-transparent" />

            <p className="text-[#7a5c45] leading-relaxed">{product.longDescription}</p>

            <ul className="space-y-3">
              {product.features.map((f, i) => (
                <motion.li
                  key={f}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.06, duration: 0.5 }}
                  className="flex items-start gap-3 text-sm text-[#1c0f08]/80"
                >
                  <span className="text-[#c4521a] mt-0.5 flex-shrink-0">✦</span>
                  {f}
                </motion.li>
              ))}
            </ul>

            <motion.button
              onClick={handleAdd}
              whileTap={{ scale: 0.97 }}
              className={`w-full py-5 rounded-full text-sm tracking-widest uppercase font-bold transition-all duration-500 ${
                added ? "bg-emerald-600 text-white" : "btn-gold"
              }`}
            >
              {added ? t("added") : t("add")}
            </motion.button>

            <p className="text-[#9a7255] text-xs text-center tracking-wide">{t("delivery")}</p>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="mt-24"
        >
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3 text-center">{t("specs_tag")}</p>
          <h2 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#1c0f08] mb-10 text-center">
            {t("specs_title")}
          </h2>
          <div className="card-luxury rounded-2xl overflow-hidden">
            {product.specs.map(({ label, value }, i) => (
              <div
                key={label}
                className={`flex justify-between items-center px-8 py-5 ${i !== product.specs.length - 1 ? "border-b border-[rgba(196,82,26,0.06)]" : ""}`}
              >
                <span className="text-[#7a5c45] text-sm tracking-wide">{label}</span>
                <span className="text-[#1c0f08] font-medium text-sm">{value}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
