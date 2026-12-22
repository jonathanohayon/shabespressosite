import { checkLogin } from "@/lib/admin/login";
import { adminDone, adminJson, originChecked } from "@/lib/admin/route";
import { adminConfig, newSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/admin/session";
import { readJson } from "@/lib/payment/read-json";

const MAX_LENGTH = 300;

const text = (value: unknown) =>
  typeof value === "string" && value.length <= MAX_LENGTH ? value : "";

export const POST = originChecked(async (req) => {
  const config = adminConfig();
  if (!config) return adminJson({ error: "login_closed" }, 503);

  const body = ((await readJson(req, 2_000)) ?? {}) as Record<string, unknown>;
  // Railway's edge sets x-real-ip to the caller's address.
  const ip = req.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
  const result = await checkLogin(config, ip, text(body.email), text(body.password));
  if (!result.ok) {
    if (result.error === "invalid_credentials") return adminJson({ error: result.error }, 401);
    const { error, retryAfterSeconds } = result;
    return adminJson({ error, retryAfterSeconds }, 429, { "Retry-After": String(retryAfterSeconds) });
  }

  const session = newSession(config);
  const res = adminDone();
  res.cookies.set(SESSION_COOKIE, session.value, {
    ...SESSION_COOKIE_OPTIONS,
    expires: session.expiresAt,
  });
  return res;
});
