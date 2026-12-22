import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { cancelled } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  if (typeof cancelled !== "boolean") return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.setCancelled((await params).id, cancelled);
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
