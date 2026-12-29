import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const POST = adminRoute<Context>(async (req, { params }) => {
  const body = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  const { what, confirmedNotSent } = body;
  if (what !== "invoice" && what !== "email" && what !== "notice") return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.retry((await params).id, {
    what,
    confirmedNotSent: confirmedNotSent === true,
  });
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
