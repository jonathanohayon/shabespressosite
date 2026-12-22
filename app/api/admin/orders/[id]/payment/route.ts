import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

const STATUS = { not_found: 404, invalid_transaction: 400 } as const;

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { transactionId, sendDocuments } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  if (typeof transactionId !== "string" || typeof sendDocuments !== "boolean") return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.recordPayment((await params).id, { transactionId, sendDocuments });
  if (result.ok) return adminJson(result);
  return adminJson(result, STATUS[result.error as keyof typeof STATUS] ?? 409);
});
