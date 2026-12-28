import type { Metadata } from "next";
import Link from "next/link";
import AuditList from "@/components/admin/AuditList";
import CouponList from "@/components/admin/coupons/CouponList";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { shopDate } from "@/lib/catalog/dates";
import { products } from "@/lib/products";

export const metadata: Metadata = { title: "Coupons" };

export default async function CouponsPage() {
  await requireAdmin();
  const service = await getAdminService();
  const [coupons, audit] = await Promise.all([service.listCoupons(), service.listAudit()]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Coupons</h1>
        <Link href="/admin/coupons/nouveau" className="btn btn-main">Nouveau coupon</Link>
      </div>
      <CouponList coupons={coupons} machines={products.map(({ id, name }) => ({ id, name }))} today={shopDate(new Date())} />
      <AuditList entries={audit.filter((e) => e.subject.startsWith("coupon:")).slice(0, 20)} coupons={coupons} />
    </>
  );
}
