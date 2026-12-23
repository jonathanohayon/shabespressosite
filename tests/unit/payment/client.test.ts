import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import he from "@/messages/he.json";
import { createTranslator } from "next-intl";
import {
  checkoutAttemptId, confirmPayment, handoverText, readRefusal, toCheckoutRequest,
} from "@/lib/payment/checkout-client";
import { CONSENT_VERSION } from "@/config/marketing-consent";
import { baseShop, toPublicCatalog } from "@/lib/catalog/base";
import { buildOrderDraft } from "@/lib/payment/order";
import { products } from "@/lib/products";
import { customer } from "./helpers";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  } as Storage;
}

const catalog = toPublicCatalog(baseShop());

describe("checkout request", () => {
  const items = [{ product: products[0], quantity: 1 }];

  it("carries choices only, in the form the server accepts", () => {
    const home = toCheckoutRequest("he", items, { ...customer, country: "FR", zip: "1" }, { method: "home" }, false);
    expect(home).toEqual({
      locale: "he",
      items: [{ id: products[0].id, quantity: 1 }],
      shipping: { method: "home", country: "FR" },
      customer: { ...customer, zip: "1" },
      marketingConsent: { accepted: false, version: CONSENT_VERSION },
    });
    expect(buildOrderDraft(home, catalog).ok).toBe(true);
    const pickup = toCheckoutRequest("fr", items, { ...customer, country: "IL" }, { method: "pickup", pickupCity: "Ashdod" }, true);
    expect(pickup?.marketingConsent).toEqual({ accepted: true, version: CONSENT_VERSION });
    expect(pickup?.shipping).toEqual({ method: "pickup", city: "Ashdod" });
    expect(buildOrderDraft(pickup, catalog).ok).toBe(true);
  });

  it("refuses a pickup for a customer abroad", () => {
    expect(toCheckoutRequest("fr", items, { ...customer, country: "FR" }, { method: "pickup", pickupCity: "Ashdod" }, false)).toBeNull();
  });
});

describe("refused payment link", () => {
  it("tells a new price and an off-sale machine apart from the rest", () => {
    expect(readRefusal(409, { error: "price_changed", amount: 330 })).toEqual({ kind: "price_changed", amount: 330, currency: "ILS" });
    expect(readRefusal(409, { error: "price_changed", amount: 101, currency: "USD" })).toEqual({ kind: "price_changed", amount: 101, currency: "USD" });
    expect(readRefusal(409, { error: "unavailable", productIds: ["a"] })).toEqual({
      kind: "unavailable",
      productIds: ["a"],
    });
    expect(readRefusal(400, { error: "invalid_shipping" })).toEqual({ kind: "invalid" });
  });

  it("never invents a price from a reply it cannot read", () => {
    const closed = { kind: "payment_unavailable" };
    expect(readRefusal(502, { error: "payment_unavailable" })).toEqual(closed);
    expect(readRefusal(503, null)).toEqual(closed);
    expect(readRefusal(409, { error: "price_changed" })).toEqual(closed);
  });
});

const useStorage = (sessionStorage: unknown) => vi.stubGlobal("window", { sessionStorage });

describe("checkout attempt", () => {
  it("keeps one id until an order is paid", async () => {
    useStorage(memoryStorage());
    const id = checkoutAttemptId();
    expect(id).toMatch(/^[\w-]{8,64}$/);
    expect(checkoutAttemptId()).toBe(id);
    const reply = (body: unknown) => vi.stubGlobal("fetch", async () => Response.json(body));
    reply({ ok: false, error: "payment_not_completed" });
    await confirmPayment("Order=A");
    expect(checkoutAttemptId()).toBe(id);
    reply({ ok: true });
    await confirmPayment("Order=A");
    expect(checkoutAttemptId()).not.toBe(id);
  });

  it("does without storage", async () => {
    useStorage({ getItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } });
    expect(checkoutAttemptId()).toBeUndefined();
    vi.stubGlobal("fetch", async () => Response.json({ ok: true, invoice: "sent", email: "sent" }));
    expect((await confirmPayment("Order=A")).screen).toBe("confirmed");
  });
});

describe("success page decision", () => {
  const query = "Id=1&CCode=0&Order=A&Fild1=a%20b&Sign=s";
  let sent: unknown[];
  const answer = (reply: () => Response) =>
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return reply();
    });
  const ask = async (q = query) => (await confirmPayment(q)).screen;

  beforeEach(() => {
    useStorage(memoryStorage());
    sent = [];
  });

  it("has nothing to confirm without an order in the address", async () => {
    answer(() => Response.json({ ok: true }));
    expect(await ask("")).toBe("nothing_to_confirm");
    expect(await ask("CCode=0")).toBe("nothing_to_confirm");
    expect(sent).toEqual([]);
  });

  it("confirms only on ok: true and sends the raw query", async () => {
    answer(() => Response.json({ ok: true, invoice: "sent", email: "sent" }));
    expect(await ask()).toBe("confirmed");
    expect(sent).toEqual([{ query }]);
    answer(() => Response.json({ ok: true, invoice: "pending", email: "pending" }));
    expect(await ask()).toBe("confirmed");
    answer(() => Response.json({ ok: "true" }));
    expect(await ask()).toBe("not_confirmed");
  });

  it("announces a follow-up when something was not sent", async () => {
    answer(() => Response.json({ ok: true, invoice: "failed", email: "sent" }));
    expect(await ask()).toBe("confirmed_follow_up");
    answer(() => Response.json({ ok: true, invoice: "sent", email: "failed" }));
    expect(await ask()).toBe("confirmed_follow_up");
    answer(() => Response.json({ ok: true, invoice: "unknown", email: "sent" }));
    expect(await ask()).toBe("confirmed_follow_up");
  });

  it("names the pickup city for a pickup order only", async () => {
    const full = () => confirmPayment(query);
    answer(() => Response.json({ ok: true, pickupCity: "אשדוד", pickupCityId: "Ashdod" }));
    expect(await full()).toEqual({ screen: "confirmed", pickupCity: "אשדוד", pickupCityId: "Ashdod" });
    for (const value of [null, 7]) {
      answer(() => Response.json({ ok: true, pickupCity: value, pickupCityId: value }));
      expect(await full()).toEqual({ screen: "confirmed", pickupCity: undefined, pickupCityId: undefined });
    }
  });

  it("separates an unfinished payment from an unknown one", async () => {
    answer(() => Response.json({ ok: false, error: "payment_not_completed" }, { status: 402 }));
    expect(await ask()).toBe("not_completed");
    answer(() => Response.json({ ok: false, error: "verification_unavailable" }, { status: 502 }));
    expect(await ask()).toBe("not_confirmed");
    answer(() => { throw new Error("offline"); });
    expect(await ask()).toBe("not_confirmed");
  });

  it.each([
    ["fr", fr, "Jérusalem", "Retrait sur place à Jérusalem", /^Livraison/],
    ["en", en, "Jerusalem", "Pickup in Jerusalem", /^Delivery/],
    ["he", he, "ירושלים", "איסוף עצמי בירושלים", /^משלוח/],
  ] as const)("says pickup or delivery, as ordered (%s)", (locale, messages, city, pickup, delivery) => {
    const t = createTranslator({ locale, messages, namespace: "Success" });
    expect(handoverText(t, city)).toBe(pickup);
    expect(handoverText(t)).toMatch(delivery);
  });

  it("has every text in the three languages", () => {
    const keys = Object.keys(fr.Success);
    expect(Object.keys(en.Success)).toEqual(keys);
    expect(Object.keys(he.Success)).toEqual(keys);
  });
});
