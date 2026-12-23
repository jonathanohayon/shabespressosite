import { checkPayPal, checkPayPalRefund } from "@/lib/orders/paypal";
import { isAuthenticWebhook, isPayPalId } from "@/lib/paypal";

const MAX_LENGTH = 100_000;
const reply = (status: number) => new Response(null, { status });

/** Money that left after the payment. */
const GIVEN_BACK = new Set(["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"]);

type Event = {
  event_type?: unknown;
  resource?: {
    id?: unknown;
    links?: unknown;
    supplementary_data?: { related_ids?: { order_id?: unknown; capture_id?: unknown } };
  };
};

/** The payment a refund is for: named in the event, or behind its "up" link. */
function captureOf({ resource }: Event): string | null {
  const named = resource?.supplementary_data?.related_ids?.capture_id;
  if (isPayPalId(named)) return named;
  const links = Array.isArray(resource?.links) ? (resource.links as { href?: unknown }[]) : [];
  for (const link of links) {
    const id = /\/v2\/payments\/captures\/([A-Za-z0-9-]+)$/.exec(String(link?.href))?.[1];
    if (isPayPalId(id)) return id;
  }
  return null;
}

/**
 * PayPal's notifications, for a payment that ended after the buyer left. Only
 * numbers are read from them: PayPal itself is then asked about the payment.
 * Anything but a 2xx makes PayPal send the notification again.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_LENGTH) return reply(413);
  let event: Event | null;
  try {
    event = JSON.parse(raw) as Event | null;
  } catch {
    return reply(400);
  }
  try {
    if (!(await isAuthenticWebhook(req.headers, raw))) return reply(401);
    const type = String(event?.event_type).slice(0, 80);
    const paypalOrderId = event?.resource?.supplementary_data?.related_ids?.order_id;
    if (GIVEN_BACK.has(type)) {
      const captureId = event && captureOf(event);
      const found = captureId ? await checkPayPalRefund(captureId) : "not_ours";
      if (found !== "noted") console.error("[paypal] money given back, look in PayPal", { type, captureId, found });
    } else if (type.startsWith("PAYMENT.CAPTURE.")) {
      const ours = isPayPalId(paypalOrderId) && (await checkPayPal(paypalOrderId));
      if (!ours) console.error("[paypal] notification for no order of ours", { type });
    }
    return reply(204);
  } catch (error) {
    console.error("[paypal] notification not handled, PayPal will repeat it", {
      code: (error as { code?: string }).code,
    });
    return reply(500);
  }
}
