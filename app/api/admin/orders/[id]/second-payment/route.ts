import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import type { SecondPaymentOutcome } from "@/lib/admin/types";
import { readJson } from "@/lib/payment/read-json";

type Context = { params: Promise<{ id: string }> };

const OUTCOMES: SecondPaymentOutcome[] = ["given_back", "wrong_number"];

export const POST = adminRoute<Context>(async (req, { params }) => {
  const { transactionId, outcome: given } = ((await readJson(req, 1_000)) ?? {}) as Record<string, unknown>;
  const outcome = OUTCOMES.find((value) => value === given);
  if (!outcome || typeof transactionId !== "string") return adminJson({ error: "invalid_request" }, 400);

  const admin = await getAdminService();
  const result = await admin.settleSecondPayment((await params).id, { transactionId, outcome });
  if (result.ok) return adminJson(result);
  return adminJson(result, result.error === "not_found" ? 404 : 409);
});
