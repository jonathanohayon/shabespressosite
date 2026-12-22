import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/config/locales";
import { findLocale } from "@/lib/orders/store";

const isLocale = (value: string | undefined): value is Locale => LOCALES.some((locale) => locale === value);

/** The order's own language: the buyer comes from Hyp, whose settings hold one address for all. */
async function localeFor(req: NextRequest): Promise<Locale> {
  const orderId = req.nextUrl.searchParams.get("Order");
  if (orderId) {
    try {
      const locale = await findLocale(orderId);
      if (locale) return locale;
    } catch (error) {
      // The code only. The page itself says what to do when the payment cannot be checked.
      console.error("[order] language not found", { code: (error as { code?: string }).code });
    }
  }
  const cookie = req.cookies.get("NEXT_LOCALE")?.value;
  if (isLocale(cookie)) return cookie;
  const accepted = (req.headers.get("accept-language") ?? "").split(",").map((part) => part.trim().slice(0, 2).toLowerCase());
  return accepted.find(isLocale) ?? DEFAULT_LOCALE;
}

/**
 * Where Hyp sends every buyer after a payment. Hyp signs its query string, and Next
 * hands a server the query encoded anew ("%20" as "+"), so a redirect from here could
 * break the signature. The browser has it as received, and passes it on itself.
 */
export async function GET(req: NextRequest) {
  const path = `/${await localeFor(req)}/success`;
  return new Response(
    `<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Shabespresso</title>
<script>location.replace(${JSON.stringify(path)} + location.search)</script>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}
