import type { Metadata } from "next";
import CouponForm from "@/components/admin/coupons/CouponForm";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { shopDate } from "@/lib/catalog/dates";

export const metadata: Metadata = { title: "Nouveau coupon" };

export default async function NewCouponPage() {
  await requireAdmin();
  const products = await (await getAdminService()).listProducts();

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Nouveau coupon</h1>
      <CouponForm saved={null} machines={products.map(({ id, name, current }) => ({ id, name, price: current.price }))} today={shopDate(new Date())} />
    </>
  );
}
