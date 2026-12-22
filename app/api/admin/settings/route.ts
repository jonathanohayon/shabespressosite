import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { parseSettings } from "@/lib/catalog/parse";
import { refreshShopPages } from "@/lib/catalog/refresh";
import { readJson } from "@/lib/payment/read-json";

export const PUT = adminRoute(async (req) => {
  const settings = parseSettings(await readJson(req, 50_000));
  if (!settings) return adminJson({ error: "invalid_request" }, 400);
  const admin = await getAdminService();
  const result = await admin.saveSettings(settings);
  if (!result.ok) return adminJson(result, 400);
  refreshShopPages();
  return adminJson(result);
});
