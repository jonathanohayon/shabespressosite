import { products } from "@/lib/products";
import ProductCard from "@/components/ProductCard";

export default function ProductsPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold mb-2 text-center">
        Nos machines
      </h1>
      <p className="text-stone-500 text-center mb-12">
        Machines à espresso manuelles portables, certifiées Kosher.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
