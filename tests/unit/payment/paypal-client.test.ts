import { afterEach, describe, expect, it, vi } from "vitest";
import { capturePayPal, confirmPayPal, createPayPalOrder } from "@/lib/payment/paypal-client";

const answer = (reply: () => Response | Promise<Response>) => vi.stubGlobal("fetch", vi.fn(async () => reply()));

afterEach(() => vi.unstubAllGlobals());

describe("creating a PayPal order", () => {
  it("gives PayPal's id and ours", async () => {
    answer(() => Response.json({ paypalOrderId: "PP1", orderId: "SB1", amount: 330 }));
    expect(await createPayPalOrder({})).toEqual({ paypalOrderId: "PP1", orderId: "SB1" });
  });

  it("is refused for the same reasons as a card payment", async () => {
    answer(() => Response.json({ error: "price_changed", amount: 400 }, { status: 409 }));
    expect(await createPayPalOrder({})).toEqual({ refusal: { kind: "price_changed", amount: 400 } });
    for (const reply of [() => new Response("<html>", { status: 502 }), () => Response.json({}), () => Promise.reject(new Error("offline"))]) {
      answer(reply);
      expect(await createPayPalOrder({})).toEqual({ refusal: { kind: "payment_unavailable" } });
    }
  });
});

describe("an order already paid", () => {
  it("is named, and the next purchase is a new attempt", async () => {
    const removeItem = vi.fn();
    vi.stubGlobal("window", { sessionStorage: { removeItem } });
    answer(() => Response.json({ error: "already_paid", orderId: "SB1" }, { status: 409 }));
    expect(await createPayPalOrder({})).toEqual({ paid: "SB1" });
    answer(() => Response.json({ ok: false, error: "already_paid", orderId: "SB1" }, { status: 409 }));
    expect(await capturePayPal("PP1")).toEqual({ state: "already_paid", orderId: "SB1" });
    expect(removeItem).toHaveBeenCalledTimes(2);
  });

  it("is not assumed without its number", async () => {
    answer(() => Response.json({ ok: false, error: "already_paid" }, { status: 409 }));
    expect(await capturePayPal("PP1")).toEqual({ state: "unknown" });
  });
});

describe("capturing a PayPal payment", () => {
  it("is paid only on the server's ok", async () => {
    answer(() => Response.json({ ok: true, invoice: "sent", email: "failed", pickupCity: "Netanya" }));
    expect(await capturePayPal("PP1")).toEqual({
      state: "paid",
      confirmation: { screen: "confirmed_follow_up", pickupCity: "Netanya" },
    });
  });

  it("is over without payment only when the server is certain", async () => {
    for (const error of ["declined", "not_completed"]) {
      answer(() => Response.json({ ok: false, error }, { status: 402 }));
      expect(await capturePayPal("PP1")).toEqual({ state: error });
    }
  });

  it("is unknown in every other case", async () => {
    const replies: (() => Response | Promise<Response>)[] = [
      () => Response.json({ ok: false, error: "unknown" }, { status: 502 }),
      () => Response.json({ ok: false, error: "something new" }, { status: 409 }),
      () => Response.json({ error: "invalid_request" }, { status: 400 }),
      () => Response.json(null),
      () => new Response("<html>", { status: 502 }),
      () => Promise.reject(new Error("offline")),
    ];
    for (const reply of replies) {
      answer(reply);
      expect(await capturePayPal("PP1")).toEqual({ state: "unknown" });
      expect(await confirmPayPal("PP1")).toEqual({ screen: "not_confirmed" });
    }
  });
});
