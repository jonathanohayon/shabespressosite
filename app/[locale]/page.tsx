import { getTranslations } from "next-intl/server";
import { products } from "@/lib/products";
import ProductCard from "@/components/ProductCard";
import HeroSection from "@/components/HeroSection";
import AnimatedSection from "@/components/AnimatedSection";
import { Link } from "@/lib/navigation";
import MagneticButton from "@/components/MagneticButton";

export default async function Home() {
  const t = await getTranslations();

  const features = [0, 1, 2, 3].map((i) => ({
    icon:  t(`Features.item${i}_icon`  as "Features.item0_icon"),
    title: t(`Features.item${i}_title` as "Features.item0_title"),
    desc:  t(`Features.item${i}_desc`  as "Features.item0_desc"),
  }));

  return (
    <>
      <HeroSection />

      {/* Features */}
      <section id="features" className="py-28 bg-white">
        <div className="max-w-6xl mx-auto px-6">
          <AnimatedSection className="text-center mb-16">
            <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-4">{t("Features.tag")}</p>
            <h2 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#1c0f08]">
              {t("Features.title")}<br />
              <span className="shimmer">{t("Features.highlight")}</span>
            </h2>
          </AnimatedSection>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f, i) => (
              <AnimatedSection key={i} delay={i * 0.08} distance={40} blur={12} duration={0.7}>
                <div className="card-luxury rounded-2xl p-6 h-full group hover:bg-white transition-all duration-300">
                  <div className="text-3xl mb-4 group-hover:scale-110 transition-transform duration-300 inline-block">
                    {f.icon}
                  </div>
                  <h3 className="font-[family-name:var(--font-playfair)] text-lg font-bold text-[#1c0f08] mb-2">{f.title}</h3>
                  <p className="text-[#7a5c45] text-sm leading-relaxed">{f.desc}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* Products */}
      <section className="py-28 bg-[#faf7f4]">
        <div className="max-w-6xl mx-auto px-6">
          <AnimatedSection className="text-center mb-16">
            <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-4">{t("Products.tag")}</p>
            <h2 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#1c0f08]">
              {t("Products.title")}
            </h2>
            <div className="h-px w-24 mx-auto mt-6 bg-gradient-to-r from-transparent via-[#c4521a] to-transparent" />
          </AnimatedSection>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {products.map((product, i) => (
              <ProductCard key={product.id} product={product} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-white relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full"
            style={{ background: "radial-gradient(ellipse, rgba(196,82,26,0.04) 0%, transparent 70%)" }} />
        </div>
        <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
          <AnimatedSection>
            <p className="font-[family-name:var(--font-playfair)] text-5xl font-bold text-[#1c0f08] mb-6 leading-tight">
              {t("CTA.title")} <span className="shimmer">{t("CTA.highlight")}</span>
            </p>
            <p className="text-[#7a5c45] mb-10 leading-relaxed">{t("CTA.desc")}</p>
            <MagneticButton testId="magnetic-cta-final">
              <Link href="/products" className="btn-gold inline-block px-12 py-4 rounded-full text-sm tracking-widest uppercase">
                {t("CTA.button")}
              </Link>
            </MagneticButton>
          </AnimatedSection>
        </div>
      </section>
    </>
  );
}
