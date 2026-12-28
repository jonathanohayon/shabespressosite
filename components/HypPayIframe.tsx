"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PAYMENT_FRAME_HEIGHT, PAYMENT_FRAME_TIMEOUT_MS } from "@/config/payment-methods";
import { useCart } from "@/context/CartContext";
import type { Customer } from "@/lib/hyp";
import {
  checkoutAttemptId,
  readRefusal,
  toCheckoutRequest,
  type CheckoutShipping,
  type Refusal,
} from "@/lib/payment/checkout-client";

export type PaymentQuote = {
  orderId: string;
  amount: number;
  subtotal: number;
  shippingCost: number;
  currency: "ILS";
};

type Props = {
  customer: Customer;
  shipping: CheckoutShipping;
  /** What the server will charge; null while unknown. */
  onQuote?: (quote: PaymentQuote | null) => void;
  /** The total the buyer agreed to; the server gives no link for another amount. */
  expectedTotal: number;
  /** The marketing box, as the buyer left it. */
  marketing: boolean;
  /** The promo code in `expectedTotal`, or null. */
  coupon: string | null;
  /** The order cannot be paid as it stands: the parent says why and what to do. */
  onRefused: (refusal: Refusal) => void;
};

type Outcome = { request: string } & (
  | { url: string }
  | { error: "payInvalid" | "payUnavailable" }
);

export default function HypPayIframe({ customer, shipping, expectedTotal, marketing, coupon, onQuote, onRefused }: Props) {
  const { items } = useCart();
  const locale = useLocale();
  const t = useTranslations("Success");
  const tp = useTranslations("Payment");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onQuoteRef = useRef(onQuote);
  const onRefusedRef = useRef(onRefused);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** Raised by "try again": the first asks for a new link, the second reloads the page. */
  const [linkAttempt, setLinkAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [frame, setFrame] = useState<{ key: string; state: "loaded" | "slow" } | null>(null);

  // A string, so a parent that rebuilds equal objects on every render does not
  // start a new payment. "" = nothing that can be sold.
  const checkout = items.length
    ? toCheckoutRequest(locale, items, customer, shipping, marketing, coupon)
    : null;
  const request = checkout ? JSON.stringify({ ...checkout, expectedTotal }) : "";
  const current = outcome?.request === request ? outcome : null;
  const url = current && "url" in current ? current.url : null;
  const frameKey = `${attempt} ${url}`;
  const frameState = frame?.key === frameKey ? frame.state : "loading";

  useEffect(() => {
    onQuoteRef.current = onQuote;
    onRefusedRef.current = onRefused;
  }, [onQuote, onRefused]);

  useEffect(() => {
    iframeRef.current?.setAttribute("allowpaymentrequest", "true");
  }, [frameKey]);

  // A page from another site never reports a failure: only silence tells.
  useEffect(() => {
    if (!url) return;
    const timer = setTimeout(
      () => setFrame((f) => (f?.key === frameKey ? f : { key: frameKey, state: "slow" })),
      PAYMENT_FRAME_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [url, frameKey]);

  useEffect(() => {
    onQuoteRef.current?.(null);
    if (!request) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/hyp/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...JSON.parse(request), attemptId: checkoutAttemptId() }),
        });
        const data = await (res.ok ? res.json() : res.json().catch(() => null));
        if (cancelled) return;
        if (!res.ok) {
          const refusal = readRefusal(res.status, data);
          setOutcome({ request, error: refusal.kind === "invalid" ? "payInvalid" : "payUnavailable" });
          onRefusedRef.current(refusal);
          return;
        }
        setOutcome({ request, url: data.url });
        const { orderId, amount, subtotal, shippingCost, currency } = data;
        onQuoteRef.current?.({ orderId, amount, subtotal, shippingCost, currency });
      } catch {
        if (!cancelled) setOutcome({ request, error: "payUnavailable" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [request, linkAttempt]);

  const error = current && "error" in current ? current.error : request ? null : "payInvalid";
  if (error) {
    return (
      <div role="alert" className="rounded-lg border border-line bg-paper p-6 text-center">
        <p className="text-danger">{t(error)}</p>
        {error === "payUnavailable" && (
          <button
            type="button"
            className="btn-secondary mt-5"
            onClick={() => {
              setOutcome(null);
              setLinkAttempt((n) => n + 1);
            }}
          >
            {tp("retry")}
          </button>
        )}
      </div>
    );
  }

  return (
    // Hyp's page is about 334px wide and cuts its sides off below that, with no
    // way to scroll: on a phone the frame takes the full width of the screen.
    <div
      className="relative overflow-hidden bg-surface max-sm:mx-[calc(50%-50vw)] max-sm:w-screen sm:rounded-lg sm:border sm:border-line"
      style={{ height: PAYMENT_FRAME_HEIGHT }}
    >
      {url && (
        <iframe
          key={frameKey}
          ref={iframeRef}
          src={url}
          title={t("payFrameTitle")}
          allow="payment"
          onLoad={() => setFrame({ key: frameKey, state: "loaded" })}
          className="h-full w-full"
        />
      )}
      {frameState !== "loaded" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-surface p-6 text-center">
          {frameState === "loading" ? (
            <>
              <span
                aria-hidden="true"
                className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-copper"
              />
              <p role="status" className="text-muted">
                {t("payLoading")}
              </p>
            </>
          ) : (
            <>
              <p role="alert">{tp("frameSlow")}</p>
              <button type="button" className="btn-secondary" onClick={() => setAttempt((n) => n + 1)}>
                {tp("retry")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
