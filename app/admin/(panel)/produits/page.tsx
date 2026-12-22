import type { Metadata } from "next";
import AuditList from "@/components/admin/AuditList";
import ProductForm from "@/components/admin/ProductForm";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { shopDate } from "@/lib/catalog/dates";

export const metadata: Metadata = { title: "Produits & prix" };

export default async function ProductsPage() {
  await requireAdmin();
  const service = await getAdminService();
  const [products, audit, settings] = await Promise.all([service.listProducts(), service.listAudit(), service.getSettings()]);
  const today = shopDate(new Date());

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Produits & prix</h1>
      <div className="mt-6 space-y-4">
        {products.map((product) => (
          <ProductForm key={product.id} product={product} today={today} generalFee={settings.delivery.international} />
        ))}
      </div>
      <AuditList entries={audit.filter((e) => e.subject.startsWith("product:")).slice(0, 20)} />
    </>
  );
}
