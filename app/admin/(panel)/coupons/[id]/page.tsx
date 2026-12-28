import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CouponForm from "@/components/admin/coupons/CouponForm";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { shopDate } from "@/lib/catalog/dates";

export const metadata: Metadata = { title: "Modifier un coupon" };

export default async function CouponPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const service = await getAdminService();
  const [coupons, products] = await Promise.all([service.listCoupons(), service.listProducts()]);
  const coupon = coupons.find((c) => c.id === id);
  if (!coupon) notFound();

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Modifier {coupon.code}</h1>
      <CouponForm saved={coupon} machines={products.map(({ id, name, current }) => ({ id, name, price: current.price }))} today={shopDate(new Date())} />
    </>
  );
}
