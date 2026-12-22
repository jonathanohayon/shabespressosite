import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import type { RecordPaymentResult } from "@/lib/admin/types";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };
type Refusal = Extract<RecordPaymentResult, { ok: false }>["error"];

const STATUS: Record<Refusal, number> = {
  invalid_request: 400,
  invalid_transaction: 400,
  not_found: 404,
  already_paid: 409,
  transaction_used: 409,
};

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { transactionId, sendDocuments } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  if (typeof transactionId !== "string" || typeof sendDocuments !== "boolean") {
    return adminJson({ error: "invalid_request" }, 400);
  }
  const admin = await getAdminService();
  const result = await admin.recordPayment((await params).id, { transactionId, sendDocuments });
  return adminJson(result, result.ok ? 200 : STATUS[result.error]);
});
