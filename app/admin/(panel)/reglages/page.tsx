import type { Metadata } from "next";
import AuditList from "@/components/admin/AuditList";
import SettingsForm from "@/components/admin/SettingsForm";
import { getAdminService, requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Réglages" };

export default async function SettingsPage() {
  await requireAdmin();
  const service = await getAdminService();
  const [settings, audit] = await Promise.all([service.getSettings(), service.listAudit()]);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Réglages</h1>
      <SettingsForm settings={settings} />
      <AuditList entries={audit.filter((e) => e.subject === "settings").slice(0, 20)} />
    </>
  );
}
