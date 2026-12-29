"use client";

import { useSyncExternalStore } from "react";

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

/** Only a device that can use it: nobody else is promised Apple Pay. */
export const useApplePay = () => useSyncExternalStore(neverChanges, canPay, () => false);
