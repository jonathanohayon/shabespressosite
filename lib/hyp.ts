/**
 * Hyp / YaadPay Pay-Protocol helpers (HMAC-SHA256 server-side via APISign).
 * Docs: https://hypay.docs.apiary.io/introduction/pay-protocol
 */

const HYP_BASE = process.env.HYP_API_URL || "https://icom.yaad.net/p/";

function creds() {
  const Masof = process.env.HYP_TERMINAL;
  const PassP = process.env.HYP_PASSP;
  const KEY = process.env.HYP_KEY;
  if (!Masof || !PassP || !KEY) {
    throw new Error("Hyp non configuré (HYP_TERMINAL / HYP_PASSP / HYP_KEY manquants)");
  }
  return { Masof, PassP, KEY };
}

export type CartLine = {
  product: { id: string; name: string; price: number };
  quantity: number;
};

export type PaySignInput = {
  total: number;
  items: CartLine[];
  locale: string;
  baseUrl: string;
  order?: string;
};

/**
 * Build the user-facing Hyp payment URL.
 * Uses Hyp's APISign endpoint so signing is done by Hyp itself (HMAC-SHA256).
 */
export async function createPaymentUrl(input: PaySignInput): Promise<string> {
  const { Masof, PassP, KEY } = creds();
  const order = input.order ?? `SB${Date.now()}`;

  const info =
    input.items
      .map((i) => `${i.product.name} x${i.quantity}`)
      .join(", ")
      .slice(0, 100) || "Shabespresso";

  const params = new URLSearchParams({
    action: "APISign",
    What: "SIGN",
    KEY,
    PassP,
    Masof,
    Amount: Number(input.total).toFixed(2),
    Info: info,
    Order: order,
    UTF8: "True",
    UTF8out: "True",
    Sign: "True",
    MoreData: "True",
    PageLang: input.locale === "he" ? "HEB" : input.locale === "fr" ? "FRA" : "ENG",
    tmp: "13",
    Coin: "1",
    successUrl: `${input.baseUrl}/${input.locale}/success`,
    cancelUrl: `${input.baseUrl}/${input.locale}/cart`,
  });

  const res = await fetch(`${HYP_BASE}?${params.toString()}`);
  const body = (await res.text()).trim();

  if (!res.ok || !body.includes("signature=")) {
    throw new Error(`Hyp APISign failed: ${body.slice(0, 300)}`);
  }

  return `${HYP_BASE}?${body}`;
}

/**
 * Verify the redirect-back from Hyp via APISign&What=VERIFY.
 * Returns the parsed Hyp response. CCode === "0" means success.
 */
export async function verifyPayment(
  redirectParams: Record<string, string>,
): Promise<{
  ok: boolean;
  ccode: string | null;
  raw: Record<string, string>;
}> {
  const { Masof, PassP, KEY } = creds();

  const params = new URLSearchParams({
    action: "APISign",
    What: "VERIFY",
    KEY,
    PassP,
    Masof,
    ...redirectParams,
  });

  const res = await fetch(`${HYP_BASE}?${params.toString()}`);
  const body = (await res.text()).trim();
  const parsed: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(body)) parsed[k] = v;

  return {
    ok: parsed["CCode"] === "0",
    ccode: parsed["CCode"] ?? null,
    raw: parsed,
  };
}
