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

let loading: Promise<PayPalSdk> | null = null;

/** Called at the payment step only, so PayPal sees nobody who is just looking around. */
export function loadPayPal(clientId: string, locale: Locale): Promise<PayPalSdk> {
  loading ??= new Promise<PayPalSdk>((resolve, reject) => {
    const script = document.createElement("script");
    // Cards stay with Hyp: PayPal shows its own button only.
    script.src = `https://www.paypal.com/sdk/js?${new URLSearchParams({
      "client-id": clientId,
      currency: "ILS",
      intent: "capture",
      components: "buttons",
      "disable-funding": "card,credit,paylater",
      locale: SDK_LOCALE[locale],
    })}`;
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error("PayPal did not load"));
    };
    script.onload = () => {
      const { paypal } = window as { paypal?: PayPalSdk };
      if (paypal) resolve(paypal);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}
