import { getAdminService } from "@/lib/admin";
import { adminRoute } from "@/lib/admin/route";

type Context = { params: Promise<{ id: string }> };

const HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** Opened in a tab of its own, so a refusal is a sentence and not JSON. */
export const GET = adminRoute<Context>(async (_req, { params }) => {
  const link = await (await getAdminService()).invoiceLink((await params).id);
  if (link) return new Response(null, { status: 302, headers: { ...HEADERS, Location: link } });
  return new Response("Ce document n’est pas disponible pour le moment. Réessayez dans quelques minutes, ou cherchez-le dans Hyp ou Yeshinvoice.", {
    status: 404,
    headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" },
  });
});
