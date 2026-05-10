"use client";

import { Link, useRouter } from "@/lib/navigation";
import Image from "next/image";
import dynamic from "next/dynamic";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Product } from "@/lib/products";
import { useCart } from "@/context/CartContext";
import MagneticButton from "@/components/MagneticButton";

const Product3DCapsule = dynamic(() => import("@/components/Product3DCapsule"), { ssr: false });

export default function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { addItem } = useCart();
  const router = useRouter();
  const t = useTranslations("ProductDetail");
  const ref = useRef<HTMLDivElement>(null);
  const [enabled3D, setEnabled3D] = useState(false);
  const [hovered, setHovered] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [8, -8]), { stiffness: 300, damping: 30 });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), { stiffness: 300, damping: 30 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const desktop = window.matchMedia("(min-width: 768px) and (hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasWebGL = !!window.WebGLRenderingContext;
    if (!desktop || reducedMotion || !hasWebGL) return;

    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setEnabled3D(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handleMouseLeave() {
    mouseX.set(0);
    mouseY.set(0);
    setHovered(false);
  }
  function handleMouseEnter() { setHovered(true); }

  function handleOrder() {
    addItem(product);
    router.push("/cart");
  }

  const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, delay: index * 0.15, ease: [0.25, 0.46, 0.45, 0.94] }}
      style={{ perspective: 1000 }}
    >
      <motion.div
        ref={ref}
        data-testid="product-card"
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="card-luxury rounded-2xl overflow-hidden group cursor-pointer"
      >
        {/* Image / 3D area */}
        <Link href={`/products/${product.slug}`}>
          <div className="relative h-64 overflow-hidden bg-[#f0e4d4]">
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
              className={`object-cover transition-opacity duration-300 group-hover:scale-110 ${enabled3D && hovered ? "opacity-0" : "opacity-100"}`}
            />
            {enabled3D && (
              <div
                aria-hidden
                className={`absolute inset-0 transition-opacity duration-300 ${hovered ? "opacity-100" : "opacity-0"}`}
              >
                <Product3DCapsule color={product.accentColor} hovered={hovered} />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#ffffff] via-transparent to-transparent opacity-60 pointer-events-none" />
            {discount > 0 && (
              <div className="absolute top-4 right-4 bg-[#c4521a] text-[#fdf6ee] text-xs font-bold px-2 py-1 rounded-full">
                -{discount}%
              </div>
            )}
            <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
              style={{ background: "linear-gradient(135deg, rgba(200,169,110,0.08) 0%, transparent 60%)" }} />
          </div>
        </Link>

        {/* Content */}
        <div className="p-6" style={{ transform: "translateZ(20px)" }}>
          <Link href={`/products/${product.slug}`}>
            <h3 className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#2c1a0e] mb-2 group-hover:text-[#c4521a] transition-colors duration-300">
              {product.name}
            </h3>
          </Link>

          <p className="text-[#9a7255] text-sm mb-5 line-clamp-2 leading-relaxed">{product.description}</p>

          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <span className="shimmer font-[family-name:var(--font-playfair)] text-2xl font-bold">₪{product.price}</span>
              {product.originalPrice > product.price && (
                <span className="text-[#9a7255] text-sm line-through">₪{product.originalPrice}</span>
              )}
            </div>

            <MagneticButton>
              <motion.button
                onClick={handleOrder}
                whileTap={{ scale: 0.95 }}
                className="btn-gold px-5 py-2 rounded-full text-xs tracking-widest uppercase transition-all duration-300"
              >
                {t("orderShort")}
              </motion.button>
            </MagneticButton>
          </div>
        </div>

        <div className="h-[2px] bg-gradient-to-r from-transparent via-[#c4521a] to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-center" />
      </motion.div>
    </motion.div>
  );
}
