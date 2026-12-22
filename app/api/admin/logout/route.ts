import { adminDone, originChecked } from "@/lib/admin/route";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/admin/session";

/** Works without a session too: the result is the same. */
export const POST = originChecked(async () => {
  const res = adminDone();
  res.cookies.set(SESSION_COOKIE, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
  return res;
});
