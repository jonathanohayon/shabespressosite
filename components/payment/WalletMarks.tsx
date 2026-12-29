"use client";

import { PAYMENT_METHODS } from "@/config/payment-methods";
import { useApplePay } from "./ApplePayItem";
import { APPLE_PAY_PATH, GOOGLE_PAY_PATH } from "./marks";

/** What Hyp's page takes besides a card number typed in. */
export default function WalletMarks() {
  const applePay = useApplePay();
  const marks = [
    ...(applePay ? [{ id: "applepay", name: "Apple Pay", path: APPLE_PAY_PATH }] : []),
    { id: "googlepay", name: "Google Pay", path: GOOGLE_PAY_PATH },
  ].filter(({ id }) => PAYMENT_METHODS.some((method) => method === id));
  return (
    <span className="flex h-7 flex-wrap items-center justify-center gap-x-3 text-ink">
      {marks.map(({ id, name, path }) => (
        <svg key={id} role="img" aria-label={name} viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9">
          <path d={path} />
        </svg>
      ))}
      {PAYMENT_METHODS.includes("bit") && <span className="font-semibold">bit</span>}
    </span>
  );
}
