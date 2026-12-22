import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { inForeign } from "@/lib/exchange-rate";
import type { Order } from "@/lib/payment/order";
import { sendInvoice } from "@/lib/yeshinvoice";
import { FAKE, captureLogs, customer, useFakeEnv } from "./helpers";

const RATE = { tenThousandths: 33_330 };
const order: Order = {
  id: "SB0123456789ABCD",
  locale: "en",
  items: [
    { product: { id: "soprano", name: "Soprano", price: 249 }, quantity: 2 },
    { product: { id: "baryton", name: "Baryton", price: 1920 }, quantity: 1 },
  ],
  shipping: { method: "home", cost: 500 },
  customer: { ...customer, country: "US", zip: "10001" },
  subtotal: 2418,
  total: 2918,
  paidWith: "paypal",
  foreign: {
    currency: "USD",
    ...inForeign([{ id: "soprano", price: 249, quantity: 2 }, { id: "baryton", price: 1920, quantity: 1 }], 500, RATE),
    rate: 3.333,
    rateDate: "2026-12-22T13:20:05.109Z",
  },
};

let sent: { url: string; headers: Headers; body: Record<string, unknown> }[];
let reply: () => Response;
let logs: string[];
beforeEach(() => {
  useFakeEnv();
  logs = captureLogs();
  sent = [];
  reply = () => Response.json({ Success: true, ErrorMessage: "", ReturnValue: { docNumber: 1, id: 2 } });
  vi.useFakeTimers({ now: new Date("2026-12-22T22:30:00Z"), toFake: ["Date"] });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    return reply();
  });
});
afterEach(() => {
  expect(logs.join()).not.toMatch(/Dana|fake-yesh/);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("writes what PayPal charged, in dollars, at the rate of the order", async () => {
  expect(await sendInvoice(order)).toBe("sent");
  const [{ url, headers, body }] = sent;
  expect(url).toBe("https://api.yeshinvoice.co.il/api/v1.1/createDocument");
  expect(JSON.parse(headers.get("Authorization")!)).toEqual({
    secret: FAKE.YESHINVOICE_SECRET_KEY, userkey: FAKE.YESHINVOICE_USER_KEY,
  });
  expect(JSON.stringify(body)).not.toContain("fake-yesh");
  const line = { vatType: 2, CurrencyId: 29, Rate: 3.333 };
  expect(body).toMatchObject({
    DocumentType: 9, statusID: 2, CurrencyID: 29, ExchangeRate: 3.333, LangID: 139,
    // Already the 23rd in Israel.
    DateCreated: "2026-12-23 00:30", MaxDate: "2026-12-23 00:30",
    RoundPriceAuto: false, SendEmail: true, SendSMS: false,
    OrderNumber: order.id, DocumentUniqueKey: order.id,
    Customer: { Name: "Dana Testfield", EmailAddress: customer.email, CountryCode: "US", ZipCode: "10001" },
    items: [
      { ...line, Name: "Soprano", Quantity: 2, Price: 75 },
      { ...line, Name: "Baryton", Quantity: 1, Price: 577 },
      { ...line, Name: "Shipping", Quantity: 1, Price: 151 },
    ],
    payments: [{ TypeID: 5, Price: 878, DueDate: "2026-12-23" }],
  });
  const items = body.items as { Quantity: number; Price: number }[];
  expect(items.reduce((sum, { Quantity, Price }) => sum + Quantity * Price, 0)).toBe(878);
  expect(String(body.DocumentUniqueKey).length).toBeLessThanOrEqual(20);
});

it("numbers the euro as the invoice service does", async () => {
  await sendInvoice({ ...order, foreign: { ...order.foreign!, currency: "EUR", rate: 3.5651 } });
  const { body } = sent[0];
  expect(body).toMatchObject({ CurrencyID: 9, ExchangeRate: 3.5651 });
  expect(body.items).toEqual(Array(3).fill(expect.objectContaining({ CurrencyId: 9, Rate: 3.5651 })));
});

it("has no line for a free delivery", async () => {
  const free = { ...order.foreign!, shippingCost: 0, total: 727 };
  await sendInvoice({ ...order, shipping: { method: "home", cost: 0 }, foreign: free });
  expect(sent[0].body.items).toHaveLength(2);
});

it("is failed only when Yeshinvoice says no", async () => {
  reply = () => Response.json({ Success: false, ErrorMessage: "no, Dana" });
  expect(await sendInvoice(order)).toBe("failed");
  reply = () => Response.json({});
  expect(await sendInvoice(order)).toBe("unknown");
  reply = () => new Response("<html>", { status: 502 });
  await expect(sendInvoice(order)).rejects.toThrow();
});

it("stays with the usual invoice in shekels for a card", async () => {
  await sendInvoice({ ...order, paidWith: "hyp" });
  expect(sent[0].url).toContain("wcOrder");
  expect(sent[0].headers.get("Authorization")).toBeNull();
  expect(sent[0].body).toMatchObject({ CurrencyID: 1, OrderDetails: { total: "2918.00" } });
});
