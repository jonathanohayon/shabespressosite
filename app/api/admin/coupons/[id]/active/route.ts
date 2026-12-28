import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { active } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  if (typeof active !== "boolean") return adminJson({ error: "invalid_request" }, 400);
  const coupon = await (await getAdminService()).setCouponActive((await params).id, active);
  return coupon ? adminJson({ ok: true, value: coupon }) : adminJson({ error: "not_found" }, 404);
});
