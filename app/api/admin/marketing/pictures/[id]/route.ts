import { getAdminService } from "@/lib/admin";
import { adminJson, adminRoute } from "@/lib/admin/route";
import { isPictureId } from "@/lib/marketing/parse";

type Context = { params: Promise<{ id: string }> };

/** A picture never changes under the same id, but stays in this browser only. */
export const GET = adminRoute<Context>(async (_req, { params }) => {
  const { id } = await params;
  const picture = isPictureId(id) ? await (await getAdminService()).getPicture(id) : null;
  if (!picture) return adminJson({ error: "not_found" }, 404);
  return new Response(new Uint8Array(picture.data), {
    headers: { "Content-Type": picture.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
});
