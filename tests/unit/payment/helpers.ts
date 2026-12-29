import { vi } from "vitest";
import { POST as createPayment } from "@/app/api/hyp/create-payment/route";
import { POST as verify } from "@/app/api/hyp/verify/route";
import { products } from "@/lib/products";

export const FAKE = {
  HYP_TERMINAL: "fake-masof",
  HYP_PASSP: "fake-passp",
  HYP_KEY: "fake-hyp-key",
  YESHINVOICE_SECRET_KEY: "fake-yesh-secret",
  YESHINVOICE_USER_KEY: "fake-yesh-user",
  RESEND_API_KEY: "fake-resend-key",
};
export const SHOP_EMAIL = "shop-copy@example.test";

export const customer = {
  firstName: "Dana",
  lastName: "Testfield",
  email: "dana@example.test",
  phone: "+972 50 000 0000",
  address: "1 Sample Street",
  city: "Sampletown",
};

export const checkout = (over: Record<string, unknown> = {}) => ({
  locale: "fr",
  items: [{ id: products[0].id, quantity: 2 }],
  shipping: { method: "home", country: "IL" },
  customer,
  ...over,
});

export function useFakeEnv() {
  for (const [name, value] of Object.entries(FAKE)) vi.stubEnv(name, value);
  vi.stubEnv("ORDER_COPY_EMAIL", SHOP_EMAIL);
}

type Reply = () => Response | Promise<Response>;

/** Replaces every provider; records each call. */
export function stubProviders(over: Partial<Record<"sign" | "verify" | "invoice" | "email" | "cancel" | "refund" | "hypInvoiceLink" | "hypInvoice", Reply>> = {}) {
  const calls = {
    sign: [] as URL[],
    verify: [] as string[],
    cancel: [] as Record<string, string>[],
    refund: [] as Record<string, string>[],
    invoice: [] as Record<string, unknown>[],
    /** Payments whose invoice was asked of Hyp. */
    hypInvoice: [] as (string | null)[],
    email: [] as {
      to: string; subject: string; html: string; key: string | null;
      replyTo?: string; headers?: Record<string, string>;
    }[],
  };
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.hostname.includes("yaad")) {
      const action = url.searchParams.get("action");
      if (action === "CancelTrans") {
        calls.cancel.push(Object.fromEntries(url.searchParams));
        const id = url.searchParams.get("TransId");
        return over.cancel?.() ?? new Response(`TransId=${id}&CCode=0&Hesh=EZ&ReversalStatus=777`);
      }
      if (action === "zikoyAPI") {
        calls.refund.push(Object.fromEntries(url.searchParams));
        return over.refund?.() ?? new Response("Id=405577499&CCode=0&ACode=0476241&HeshASM=EZ");
      }
      if (url.searchParams.get("ACTION") === "PrintHesh") {
        const id = url.searchParams.get("TransId");
        calls.hypInvoice.push(id);
        return over.hypInvoiceLink?.() ?? new Response(`Masof=${FAKE.HYP_TERMINAL}&TransId=${id}&action=PrintHesh&type=EZCOUNT&signature=fake`);
      }
      if (action === "PrintHesh") return over.hypInvoice?.() ?? new Response("%PDF-1.4 fake");
      if (url.searchParams.get("What") === "SIGN") {
        calls.sign.push(url);
        return over.sign?.() ?? new Response("action=pay&Amount=1&signature=fake");
      }
      calls.verify.push(url.search.slice(1));
      return over.verify?.() ?? new Response("CCode=0");
    }
    if (url.hostname.includes("yeshinvoice")) {
      calls.invoice.push(JSON.parse(String(init?.body)));
      return over.invoice?.() ?? Response.json({ Success: true });
    }
    if (url.hostname.includes("resend")) {
      const { to, subject, html, reply_to: replyTo, headers } = JSON.parse(String(init?.body));
      calls.email.push({ to, subject, html, replyTo, headers, key: new Headers(init?.headers).get("Idempotency-Key") });
      return over.email?.() ?? Response.json({ id: "fake" });
    }
    throw new Error(`unexpected host ${url.hostname}`);
  });
  return calls;
}

const post = (body: unknown) =>
  new Request("http://shop.test/api", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

export async function create(body: unknown = checkout()) {
  const res = await createPayment(post(body));
  return { status: res.status, body: await res.json() };
}

export async function confirm(query: unknown, extra = {}) {
  const res = await verify(post({ query, ...extra }));
  return { status: res.status, body: await res.json() };
}

/** The query string Hyp would append for this order. */
export const redirectFor = (
  order: { orderId: string; amount: number },
  over: { ccode?: string; amount?: string; order?: string; id?: string } = {},
) =>
  `Id=${over.id ?? `7${order.orderId}`}&CCode=${over.ccode ?? "0"}&Amount=${over.amount ?? order.amount}` +
  `&ACode=0012345&Order=${over.order ?? order.orderId}&Fild1=Dana%20Testfield&Fild2=&Fild3=&Sign=abc123`;

/** Everything written to the console during the test. */
export function captureLogs() {
  const lines: string[] = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      lines.push(args.map((a) => (a instanceof Error ? String(a.stack) : JSON.stringify(a))).join(" "));
    });
  }
  return lines;
}
