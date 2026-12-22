import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { parseOverride } from "@/lib/catalog/parse";
import { refreshShopPages } from "@/lib/catalog/refresh";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const PUT = adminRoute<Context>(async (req, { params }) => {
  const override = parseOverride(await readJson(req, 2_000));
  if (!override) return adminJson({ error: "invalid_request" }, 400);
  const admin = await getAdminService();
  const result = await admin.saveProduct((await params).id, override);
  if (!result.ok) return adminJson(result, result.errors.includes("unknown_product") ? 404 : 400);
  refreshShopPages();
  return adminJson(result);
});
