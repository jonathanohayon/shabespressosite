import { getAdminService } from "@/lib/admin";
import { adminDone, adminJson, adminRoute } from "@/lib/admin/route";
import { parseCoupon } from "@/lib/coupons/rules";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

export const PUT = adminRoute<Context>(async (req, { params }) => {
  const coupon = parseCoupon(await readJson(req, 2_000));
  if (!coupon) return adminJson({ error: "invalid_request" }, 400);
  const result = await (await getAdminService()).saveCoupon((await params).id, coupon);
  if (result.ok) return adminJson(result);
  return adminJson(result, result.errors.includes("unknown_coupon") ? 404 : 400);
});

export const DELETE = adminRoute<Context>(async (_req, { params }) => {
  const deleted = await (await getAdminService()).deleteCoupon((await params).id);
  return deleted ? adminDone() : adminJson({ error: "not_found" }, 404);
});
