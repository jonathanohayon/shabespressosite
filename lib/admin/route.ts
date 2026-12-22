/** Wrappers every /api/admin route goes through. */
import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "./index";

const NO_STORE = { "Cache-Control": "no-store" };

export function adminJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export const adminDone = () => new NextResponse(null, { status: 204, headers: NO_STORE });

/** A browser always sends Origin with a write; a missing one is refused too. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

type Handler<Context> = (req: NextRequest, context: Context) => Promise<Response>;

/** Origin check only: for login and logout. */
export function originChecked<Context>(handler: Handler<Context>): Handler<Context> {
  return async (req, context) => {
    if (!["GET", "HEAD"].includes(req.method) && !sameOrigin(req)) {
      return adminJson({ error: "forbidden" }, 403);
    }
    try {
      return await handler(req, context);
    } catch (error) {
      const { name, code } = error as { name?: string; code?: string };
      console.error("[admin] request failed", { path: req.nextUrl.pathname, name, code });
      return adminJson({ error: "unavailable" }, 503);
    }
  };
}

/** Signed-in admin only. Every other /api/admin route is exported through this. */
export function adminRoute<Context>(handler: Handler<Context>): Handler<Context> {
  return originChecked(async (req, context) => {
    if (!(await getAdminSession())) return adminJson({ error: "unauthorized" }, 401);
    return handler(req, context);
  });
}
