import { getAdminSession } from "@/lib/admin";
import { adminDone, originChecked } from "@/lib/admin/route";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/admin/session";
import { signOutEverywhere } from "@/lib/admin/sign-out";

/**
 * Ends every open session, but only when asked by one of them: otherwise anyone
 * could sign the admin out. With the database down it answers 503 and the cookie
 * stays, so the admin knows the session is still open.
 */
export const POST = originChecked(async () => {
  if (await getAdminSession()) await signOutEverywhere();
  const res = adminDone();
  res.cookies.set(SESSION_COOKIE, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
  return res;
});
