import { isRtl, pickLocale } from "@/config/locales";
import { FOLLOW_UP_STRINGS } from "@/lib/email/follow-up-strings";
import { escape } from "@/lib/email/layout";
import { unsubscribe } from "@/lib/orders/follow-ups";

export const dynamic = "force-dynamic";

type State = "asking" | "done" | "failed";

function page(req: Request, state: State, status = 200): Response {
  const locale = pickLocale(new URL(req.url).searchParams.get("l") ?? "");
  const t = FOLLOW_UP_STRINGS[locale].page;
  const content = {
    // No action: the form posts to this same address.
    asking: `<form method="post"><p id="working" hidden>${escape(t.working)}</p><button>${escape(t.button)}</button></form>
<script>document.getElementById("working").hidden=false;document.querySelector("button").hidden=true;document.forms[0].submit()</script>`,
    done: `<p>${escape(t.done)}</p><p>${escape(t.orders)}</p>`,
    failed: `<p>${escape(t.failed)}</p><form method="post"><button>${escape(t.button)}</button></form>`,
  }[state];
  return new Response(
    `<!DOCTYPE html>
<html lang="${locale}" dir="${isRtl(locale) ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(t.title)} | Shabespresso</title>
<style>body{margin:0;padding:15vh 24px;background:#faf7f4;color:#1c0f08;font:17px/1.6 "Helvetica Neue",Helvetica,Arial,sans-serif}
main{max-width:32rem;margin:auto}h1{font:700 30px/1.25 Georgia,serif;margin:0 0 16px}
button{min-height:48px;padding:0 24px;border:0;border-radius:8px;background:#1c0f08;color:#fff;font:inherit;cursor:pointer}[hidden]{display:none}</style></head>
<body><main><h1>${escape(t.title)}</h1>${content}</main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Frame-Options": "DENY",
      },
    },
  );
}

/**
 * Changes nothing by itself: mail scanners open every link. The page then posts
 * on its own, so the buyer clicks once; without JavaScript there is a button.
 */
export function GET(req: Request) {
  return page(req, "asking");
}

/** Also called directly by mail programs with their own "unsubscribe" button. */
export async function POST(req: Request) {
  try {
    await unsubscribe(new URL(req.url).searchParams.get("t") ?? "");
  } catch (error) {
    // The code only: a database message can quote the customer's details.
    console.error("[orders] opt-out not saved", { code: (error as { code?: string }).code });
    return page(req, "failed", 503);
  }
  return page(req, "done");
}
