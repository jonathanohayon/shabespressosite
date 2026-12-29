import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { parseSettings } from "@/lib/catalog/parse";
import { refreshShopPages } from "@/lib/catalog/refresh";
import { readJson } from "@/lib/payment/read-json";

export const PUT = adminRoute(async (req) => {
  // Room for 50 cities with every detail filled in.
  const admin = await getAdminService();
  const settings = parseSettings(await readJson(req, 300_000), (await admin.getSettings()).customs);
  if (!settings) return adminJson({ error: "invalid_request" }, 400);
  const result = await admin.saveSettings(settings);
  if (!result.ok) return adminJson(result, 400);
  refreshShopPages();
  return adminJson(result);
});
