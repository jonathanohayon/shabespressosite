import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { parseCoupon } from "@/lib/coupons/rules";
import { readJson } from "@/lib/payment/read-json";

export const POST = adminRoute(async (req) => {
  const coupon = parseCoupon(await readJson(req, 2_000));
  if (!coupon) return adminJson({ error: "invalid_request" }, 400);
  const result = await (await getAdminService()).saveCoupon(null, coupon);
  return adminJson(result, result.ok ? 200 : 400);
});
