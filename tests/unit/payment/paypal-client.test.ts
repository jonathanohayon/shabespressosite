import { afterEach, describe, expect, it, vi } from "vitest";
import { capturePayPal, confirmPayPal, createPayPalOrder } from "@/lib/payment/paypal-client";
import { loadPayPal } from "@/lib/payment/paypal-sdk";

const answer = (reply: () => Response | Promise<Response>) => vi.stubGlobal("fetch", vi.fn(async () => reply()));

afterEach(() => vi.unstubAllGlobals());

describe("creating a PayPal order", () => {
  it("gives PayPal's id and ours", async () => {
    answer(() => Response.json({ paypalOrderId: "PP1", orderId: "SB1", amount: 330 }));
    expect(await createPayPalOrder({})).toEqual({ paypalOrderId: "PP1", orderId: "SB1" });
  });

  it("is refused for the same reasons as a card payment", async () => {
    answer(() => Response.json({ error: "price_changed", amount: 400 }, { status: 409 }));
    expect(await createPayPalOrder({})).toEqual({ refusal: { kind: "price_changed", amount: 400, currency: "ILS" } });
    for (const reply of [() => new Response("<html>", { status: 502 }), () => Response.json({}), () => Promise.reject(new Error("offline"))]) {
      answer(reply);
      expect(await createPayPalOrder({})).toEqual({ refusal: { kind: "payment_unavailable" } });
    }
  });
});

describe("an order already paid", () => {
  it("is named, at create and at capture", async () => {
    answer(() => Response.json({ error: "already_paid", orderId: "SB1" }, { status: 409 }));
    expect(await createPayPalOrder({})).toEqual({ refusal: { kind: "already_paid", orderId: "SB1" } });
    answer(() => Response.json({ ok: false, error: "already_paid", orderId: "SB1" }, { status: 409 }));
    expect(await capturePayPal("PP1")).toEqual({ state: "already_paid", orderId: "SB1" });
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

describe("PayPal's script", () => {
  it("is loaded once for each currency, under its own name", async () => {
    const added: { src: string; dataset: Record<string, string>; onload?: () => void }[] = [];
    const page: Record<string, unknown> = {};
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", {
      createElement: () => ({ src: "", dataset: {}, remove() {} }),
      head: { append: (script: (typeof added)[number]) => added.push(script) },
    });
    const dollars = loadPayPal("ID", "en", "USD");
    expect(loadPayPal("ID", "en", "USD")).toBe(dollars);
    void loadPayPal("ID", "en", "ILS");
    expect(added.map(({ src }) => new URL(src).searchParams.get("currency"))).toEqual(["USD", "ILS"]);
    page[added[0].dataset.namespace] = "the dollar button";
    added[0].onload!();
    expect(await dollars).toBe("the dollar button");
    expect(added[1].dataset.namespace).not.toBe(added[0].dataset.namespace);
  });
});
