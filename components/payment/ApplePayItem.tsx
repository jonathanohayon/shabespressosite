"use client";

import { useSyncExternalStore } from "react";
import { APPLE_PAY_PATH } from "./marks";

type ApplePayWindow = Window & { ApplePaySession?: { canMakePayments(): boolean } };

/** Safari throws here on a page without https. */
function canPay(): boolean {
  try {
    return (window as ApplePayWindow).ApplePaySession?.canMakePayments() ?? false;
  } catch {
    return false;
  }
}

const neverChanges = () => () => {};

/** Only for a device that can use it: nobody else is promised Apple Pay. */
export const useApplePay = () => useSyncExternalStore(neverChanges, canPay, () => false);

export default function ApplePayItem({ className }: { className: string }) {
  if (!useApplePay()) return null;
  return (
    <li className={className}>
      <svg role="img" aria-label="Apple Pay" viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9">
        <path d={APPLE_PAY_PATH} />
      </svg>
    </li>
  );
}
