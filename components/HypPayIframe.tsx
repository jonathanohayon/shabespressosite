"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useCart } from "@/context/CartContext";
import type { Customer } from "@/lib/hyp";
import { toCheckoutRequest, type CheckoutShipping } from "@/lib/payment/checkout-client";
import { saveOrderToken } from "@/lib/payment/order-storage";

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
  /** Accepted for older callers and ignored: the server sets the amount. */
  total?: number;
};

type Outcome = { request: string } & (
  | { url: string }
  | { error: "payInvalid" | "payUnavailable" }
);

export default function HypPayIframe({ customer, shipping, onQuote }: Props) {
  const { items } = useCart();
  const locale = useLocale();
  const t = useTranslations("Success");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onQuoteRef = useRef(onQuote);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  // A string, so a parent that rebuilds equal objects on every render does not
  // start a new payment. "" = nothing that can be sold.
  const checkout = items.length
    ? toCheckoutRequest(locale, items, customer, shipping)
    : null;
  const request = checkout ? JSON.stringify(checkout) : "";
  const current = outcome?.request === request ? outcome : null;
  const url = current && "url" in current ? current.url : null;

  useEffect(() => {
    onQuoteRef.current = onQuote;
  }, [onQuote]);

  useEffect(() => {
    iframeRef.current?.setAttribute("allowpaymentrequest", "true");
  }, [url]);

  useEffect(() => {
    onQuoteRef.current?.(null);
    if (!request) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/hyp/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: request,
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setOutcome({
            request,
            error: res.status === 400 ? "payInvalid" : "payUnavailable",
          });
          return;
        }
        // Saved before the payment page shows: without it a paid order could not
        // be confirmed, so a browser that refuses storage does not get to pay.
        saveOrderToken(window.localStorage, data.orderId, data.orderToken);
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
  }, [request]);

  if (request && !current) {
    return (
      <div className="w-full h-[720px] rounded-2xl border border-[rgba(196,82,26,0.15)] flex items-center justify-center bg-[#faf7f4]">
        <p className="text-[#7a5c45] text-sm tracking-widest uppercase animate-pulse">
          {t("payLoading")}
        </p>
      </div>
    );
  }

  if (!url) {
    return (
      <p className="text-red-500 text-sm text-center py-6">
        {t(current && "error" in current ? current.error : "payInvalid")}
      </p>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      src={url}
      title={t("payFrameTitle")}
      allow="payment"
      // Hyp's page is about 334px wide and cuts its sides off below that, with no
      // way to scroll: on a phone the frame takes the full width of the screen.
      className="h-[720px] w-full bg-white max-sm:mx-[calc(50%-50vw)] max-sm:w-screen max-sm:max-w-none sm:rounded-2xl sm:border sm:border-[rgba(196,82,26,0.15)]"
    />
  );
}
