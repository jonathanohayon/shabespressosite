import type { Metadata } from "next";
import MarketingView, { type Query } from "@/components/admin/marketing/MarketingView";
import { getAdminService, requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Analyse marketing" };

export default async function MarketingPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  return <MarketingView data={await (await getAdminService()).getMarketing()} query={await searchParams} />;
}
