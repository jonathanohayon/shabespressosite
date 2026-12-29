import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import type { HandoverRequest } from "@/lib/admin/types";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

const MAX_TRACKING = 300;

function parse(body: unknown): HandoverRequest | null {
  const { done, tracking = null, notify } = (body ?? {}) as Record<string, unknown>;
  if (done === false) return { done };
  if (done !== true || typeof notify !== "boolean") return null;
  if (tracking === null) return { done, tracking, notify };
  if (typeof tracking !== "string" || tracking.length > MAX_TRACKING || /\p{Cc}/u.test(tracking)) return null;
  return { done, tracking: tracking.trim() || null, notify };
}

export const POST = adminRoute<Context>(async (req, { params }) => {
  const request = parse(await readJson(req, 2_000));
  if (!request) return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.handOver((await params).id, request);
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
