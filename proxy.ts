import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const handleLocale = createMiddleware(routing);

/**
 * Behind a TLS proxy that sends no x-forwarded-port (Railway), Next fills in
 * the port it listens on and next-intl copies it into its redirects, giving
 * https://<host>:8080/fr. The public port of an https request is 443.
 */
function withPublicPort(request: NextRequest): NextRequest {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  if (proto !== "https") return request;

  const headers = new Headers(request.headers);
  // next-intl ignores a comma-separated protocol, so pass on the first value.
  headers.set("x-forwarded-proto", proto);
  headers.set("x-forwarded-port", "443");
  return new NextRequest(request, { headers });
}

export function proxy(request: NextRequest) {
  return handleLocale(withPublicPort(request));
}

export const config = {
  // /admin has no language: it must not be redirected to /fr/admin. /success finds
  // the language of the order itself: see app/success/route.ts.
  matcher: ["/((?!api|admin(?:/|$)|success$|_next|_vercel|.*\\..*).*)"],
};
