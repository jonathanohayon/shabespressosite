/** What every means of payment does first: read the request and price it from today's catalogue. */
import "server-only";

import { NextResponse } from "next/server";
import { DOLLARS_OPEN, ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { getCheckoutCatalog } from "@/lib/catalog";
import type { PublicCatalog } from "@/lib/catalog/types";
import type { DollarRate } from "@/lib/exchange-rate";
import { getDollarRate } from "@/lib/orders/dollar-rate";
import type { CreatePaymentError } from "./checkout-contract";
import { parseConsent, type Consent } from "./consent";
import { buildOrderDraft, type OrderDraft } from "./order";
import { readJson } from "./read-json";

const ATTEMPT_ID = /^[\w-]{8,64}$/;

export const refuse = (body: CreatePaymentError, status: number) => NextResponse.json(body, { status });

export type Checkout = { draft: OrderDraft; attemptId: string | null; consent: Consent };

/** `dollars`: this means of payment can take them. */
export async function readCheckout(req: Request, { dollars = false } = {}): Promise<Checkout | { refusal: NextResponse }> {
  if (!ONLINE_PAYMENT_OPEN) return { refusal: refuse({ error: "checkout_closed" }, 503) };

  const body = await readJson(req);
  let catalog: PublicCatalog;
  let rate: DollarRate | null;
  try {
    catalog = await getCheckoutCatalog();
    rate = dollars && DOLLARS_OPEN ? await getDollarRate() : null;
  } catch (error) {
    // Without today's prices nothing is sold, rather than sold at an old price.
    console.error("[catalog] prices unavailable, nothing to pay", {
      code: (error as { code?: string }).code,
    });
    return { refusal: refuse({ error: "payment_unavailable" }, 502) };
  }
  const result = buildOrderDraft(body, catalog, rate);
  if (!result.ok) {
    const { problem } = result;
    const conflict = problem.error === "price_changed" || problem.error === "unavailable";
    return { refusal: refuse(problem, conflict ? 409 : 400) };
  }
  const { attemptId, marketingConsent } = body as { attemptId?: unknown; marketingConsent?: unknown };
  return {
    draft: result.draft,
    attemptId: typeof attemptId === "string" && ATTEMPT_ID.test(attemptId) ? attemptId : null,
    consent: parseConsent(marketingConsent),
  };
}
