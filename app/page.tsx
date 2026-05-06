import { products } from "@/lib/products";
import ProductCard from "@/components/ProductCard";
import HeroSection from "@/components/HeroSection";
import AnimatedSection from "@/components/AnimatedSection";
import Link from "next/link";

const features = [
  {
    icon: "⚡",
    title: "Sans électricité",
    desc: "Fonctionne sans batterie ni courant. Idéal pour le Shabbat et les voyages.",
  },
  {
    icon: "✡",
    title: "Certifié Kosher",
    desc: "Certifié par Mahon Technologia VaHalacha Rav Alperin, Badatz Ohel Moshe et Tsomet.",
  },
  {
    icon: "☕",
    title: "Espresso d'exception",
    desc: "Jusqu'à 18 bars de pression. Crème de 9mm. Comme au meilleur café de Tel Aviv.",
  },
  {
    icon: "🎖",
    title: "Fait à Jérusalem",
    desc: "Chaque machine est conçue et fabriquée à Jérusalem par Aromesso.",
  },
];

export default function Home() {
  return (
    <>
      <HeroSection />

      {/* Features */}
      <section id="features" className="py-28 bg-white">
        <div className="max-w-6xl mx-auto px-6">
          <AnimatedSection className="text-center mb-16">
            <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-4">Pourquoi Shabespresso</p>
            <h2 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#2c1a0e]">
              L&apos;art du café,<br />
              <span className="shimmer">sans compromis</span>
            </h2>
          </AnimatedSection>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f, i) => (
              <AnimatedSection key={f.title} delay={i * 0.1}>
                <div className="card-luxury rounded-2xl p-6 h-full group hover:bg-[#ffffff] transition-all duration-300">
                  <div className="text-3xl mb-4 group-hover:scale-110 transition-transform duration-300 inline-block">
                    {f.icon}
                  </div>
                  <h3 className="font-[family-name:var(--font-playfair)] text-lg font-bold text-[#2c1a0e] mb-2">
                    {f.title}
                  </h3>
                  <p className="text-[#9a7255] text-sm leading-relaxed">{f.desc}</p>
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
            <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-4">Notre collection</p>
            <h2 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl font-bold text-[#2c1a0e]">
              Choisissez votre machine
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

      {/* CTA Banner */}
      <section className="py-24 bg-white relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full"
            style={{ background: "radial-gradient(ellipse, rgba(200,169,110,0.06) 0%, transparent 70%)" }} />
        </div>
        <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
          <AnimatedSection>
            <p className="font-[family-name:var(--font-playfair)] text-5xl font-bold text-[#2c1a0e] mb-6 leading-tight">
              Offrez l&apos;espresso <span className="shimmer">parfait</span>
            </p>
            <p className="text-[#9a7255] mb-10 leading-relaxed">
              Livraison en 5 jours en Israël. Expédition internationale disponible. Garantie 12 mois.
            </p>
            <Link href="/products" className="btn-gold inline-block px-12 py-4 rounded-full text-sm tracking-widest uppercase">
              Commander maintenant
            </Link>
          </AnimatedSection>
        </div>
      </section>
    </>
  );
}
