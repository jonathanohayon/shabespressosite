import { expect, vi } from "vitest";
import { stubProviders } from "../unit/payment/helpers";

export const KEYS = {
  PAYPAL_CLIENT_ID: "fake-paypal-id",
  PAYPAL_CLIENT_SECRET: "fake-paypal-secret",
  PAYPAL_WEBHOOK_ID: "fake-webhook-id",
  PAYPAL_ENV: "sandbox",
};

type Unit = { custom_id: string; amount: { currency_code: string; value: string } };
type Kept = { status: string; unit: Unit; captures: { id: string; status: string; amount?: unknown }[]; sent: unknown };

/** PayPal, reduced to what the documentation says of each call. */
export function stubPayPal() {
  const providers = stubProviders();
  const others = globalThis.fetch;
  const orders = new Map<string, Kept>();
  const paypal = {
    ...providers,
    orders,
    captureCalls: 0,
    refundCalls: 0,
    /** What the next refunds do. */
    refundMode: "COMPLETED" as string,
    unreadableOrder: "",
    /** What the next captures do. */
    mode: "COMPLETED" as string,
    readable: true,
    authentic: true,
    webhookBody: "",
    approve: (id: string) => void (orders.get(id)!.status = "APPROVED"),
    setCapture: (id: string, over: object) => void Object.assign(orders.get(id)!.captures[0], over),
  };
  const refused = (issue: string) => Response.json({ name: "UNPROCESSABLE_ENTITY", details: [{ issue }] }, { status: 422 });
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (!url.hostname.includes("paypal")) return others(input, init);
    expect(url.origin).toBe("https://api-m.sandbox.paypal.com");
    if (url.pathname === "/v1/oauth2/token") return Response.json({ access_token: "fake-token", expires_in: 3600 });
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fake-token");
    if (url.pathname.startsWith("/v1/notifications")) {
      paypal.webhookBody = String(init?.body);
      return Response.json({ verification_status: paypal.authentic ? "SUCCESS" : "FAILURE" });
    }
    const [, captureId, refund] = /^\/v2\/payments\/captures\/(\w+)(\/refund)?$/.exec(url.pathname) ?? [];
    if (captureId) {
      const kept = [...orders.values()].flatMap((order) => order.captures).find(({ id }) => id === captureId);
      if (!paypal.readable || !kept) return new Response("", { status: kept ? 503 : 404 });
      if (!refund) return Response.json({ id: captureId, status: kept.status });
      paypal.refundCalls += 1;
      if (paypal.refundMode === "silent") throw new Error("no answer");
      if (paypal.refundMode === "PENDING") return Response.json({ id: "REFUND01", status: "PENDING" }, { status: 201 });
      if (paypal.refundMode === "TRANSACTION_DISPUTED") return refused(paypal.refundMode);
      kept.status = "REFUNDED";
      if (paypal.refundMode === "lost") throw new Error("no answer");
      return Response.json({ id: "REFUND01", status: "COMPLETED" }, { status: 201 });
    }
    const [, id, action] = /^\/v2\/checkout\/orders(?:\/(\w+))?(?:\/(capture))?$/.exec(url.pathname)!;
    if (!id) {
      const sent = JSON.parse(String(init?.body));
      const newId = `FAKEORDER${String(orders.size + 1).padStart(4, "0")}${Math.random().toString(36).slice(2, 6)}`;
      orders.set(newId, { status: "CREATED", unit: sent.purchase_units[0], captures: [], sent });
      return Response.json({ id: newId, status: "CREATED" }, { status: 201 });
    }
    const order = orders.get(id);
    if (!order) return Response.json({ name: "RESOURCE_NOT_FOUND" }, { status: 404 });
    if (!action) {
      if (!paypal.readable || id === paypal.unreadableOrder) return new Response("", { status: 503 });
      const { custom_id } = order.unit;
      return Response.json({ id, status: order.status, purchase_units: [{ custom_id, payments: { captures: order.captures } }] });
    }
    paypal.captureCalls += 1;
    if (order.status === "COMPLETED") return refused("ORDER_ALREADY_CAPTURED");
    if (order.status !== "APPROVED") return refused("ORDER_NOT_APPROVED");
    if (paypal.mode === "INSTRUMENT_DECLINED") return refused(paypal.mode);
    if (paypal.mode === "silent") throw new Error("no answer");
    const lost = paypal.mode === "lost";
    order.status = "COMPLETED";
    order.captures.push({ id: `CAPTURE${id}`, status: lost ? "COMPLETED" : paypal.mode, amount: order.unit.amount });
    if (lost) throw new Error("no answer");
    return Response.json({ id, status: "COMPLETED" }, { status: 201 });
  });
  return paypal;
}
