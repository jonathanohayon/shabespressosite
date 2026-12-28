import type { Metadata } from "next";
import Link from "next/link";
import AuditList from "@/components/admin/AuditList";
import CouponList from "@/components/admin/coupons/CouponList";
import { SITE_BASE_URL } from "@/config/brand";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { shopDate } from "@/lib/catalog/dates";
import { products } from "@/lib/products";

export const metadata: Metadata = { title: "Coupons" };

export default async function CouponsPage({ searchParams }: { searchParams: Promise<{ partager?: string | string[] }> }) {
  await requireAdmin();
  const service = await getAdminService();
  const [coupons, audit, sold, { partager }] = await Promise.all([service.listCoupons(), service.listAudit(), service.listProducts(), searchParams]);
  const machines = products.map(({ id, name, slug, price }) => {
    const current = sold.find((p) => p.id === id)?.current;
    return { id, name, slug, price: current?.price ?? price, available: current?.available ?? false };
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Coupons</h1>
        <Link href="/admin/coupons/nouveau" className="btn btn-main">Nouveau coupon</Link>
      </div>
      <CouponList coupons={coupons} machines={machines} today={shopDate(new Date())} origin={SITE_BASE_URL} share={typeof partager === "string" ? partager : null} />
      <AuditList entries={audit.filter((e) => e.subject.startsWith("coupon:")).slice(0, 20)} coupons={coupons} />
    </>
  );
}
