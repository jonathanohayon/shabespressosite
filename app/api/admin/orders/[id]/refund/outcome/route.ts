import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import type { RefundSeen } from "@/lib/admin/types";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

const SEEN: RefundSeen[] = ["cancelled", "refunded", "nothing"];

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { saw: given } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  const saw = SEEN.find((value) => value === given);
  if (!saw) return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.resolveRefund((await params).id, saw);
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
