import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { amount } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) {
    return adminJson({ error: "invalid_request" }, 400);
  }

  const admin = await getAdminService();
  const result = await admin.refund((await params).id, { amount });
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
