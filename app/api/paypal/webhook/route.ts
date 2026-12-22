import { checkPayPal } from "@/lib/orders/paypal";
import { isAuthenticWebhook, isPayPalId } from "@/lib/paypal";

const MAX_LENGTH = 100_000;
const reply = (status: number) => new Response(null, { status });

/** Money that leaves after the payment: the owner acts, nothing here does. */
const ALARMS = new Set(["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"]);

type Event = {
  event_type?: unknown;
  resource?: { id?: unknown; supplementary_data?: { related_ids?: { order_id?: unknown } } };
};

/**
 * PayPal's notifications, for a payment that ended after the buyer left. Only the
 * order number is read from them: PayPal itself is then asked about the payment.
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
    if (ALARMS.has(type)) {
      const refund = isPayPalId(event?.resource?.id) ? event.resource.id : null;
      console.error("[paypal] money given back, look in PayPal", { type, id: refund });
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
