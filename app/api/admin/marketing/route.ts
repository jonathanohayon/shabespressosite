import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { parseMarketingFile } from "@/lib/marketing/parse";
import { readJson } from "@/lib/payment/read-json";

/** Loads a file of figures, for the days read before Meta and Wix are connected. */
export const PUT = adminRoute(async (req) => {
  const file = parseMarketingFile(await readJson(req, 8_000_000));
  if (!file) return adminJson({ error: "invalid_request" }, 400);
  await (await getAdminService()).importMarketing(file);
  return adminJson({ ok: true });
});
