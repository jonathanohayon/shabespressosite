import type { Currency } from "@/config/currencies";
import type { Locale } from "@/config/locales";

/** The part of PayPal's JavaScript SDK (v5, buttons) used here. */
export type PayPalButtons = { isEligible(): boolean; render(target: HTMLElement): Promise<void>; close(): Promise<void> };
export type PayPalSdk = {
  Buttons(options: {
    style?: Record<string, string | number | boolean>;
    createOrder(): Promise<string>;
    onApprove(data: { orderID: string }, actions: { restart(): Promise<void> }): Promise<void>;
    onCancel(): void;
    onError(error: unknown): void;
  }): PayPalButtons;
};

const SDK_LOCALE: Record<Locale, string> = { fr: "fr_FR", en: "en_US", he: "he_IL" };

/** One script takes one currency. Each has its own name in `window`, so both can be on the page. */
const loading: Partial<Record<Currency, Promise<PayPalSdk>>> = {};

/** Called once the buyer chose PayPal, so PayPal sees nobody else. */
export function loadPayPal(clientId: string, locale: Locale, currency: Currency): Promise<PayPalSdk> {
  const name = `paypal${currency}`;
  return (loading[currency] ??= new Promise<PayPalSdk>((resolve, reject) => {
    const script = document.createElement("script");
    // Cards stay with Hyp: PayPal shows its own button only.
    script.src = `https://www.paypal.com/sdk/js?${new URLSearchParams({
      "client-id": clientId,
      currency,
      intent: "capture",
      components: "buttons",
      "disable-funding": "card,credit,paylater",
      locale: SDK_LOCALE[locale],
    })}`;
    script.dataset.namespace = name;
    const fail = () => {
      delete loading[currency];
      script.remove();
      reject(new Error("PayPal did not load"));
    };
    script.onload = () => {
      const paypal = (window as unknown as Record<string, PayPalSdk | undefined>)[name];
      if (paypal) resolve(paypal);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  }));
}
