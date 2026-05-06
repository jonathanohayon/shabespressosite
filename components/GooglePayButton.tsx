"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/context/CartContext";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";

const GPAY_SCRIPT_SRC = "https://pay.google.com/gp/p/js/pay.js";

declare global {
  interface Window {
    google?: {
      payments?: {
        api?: {
          PaymentsClient: new (config: { environment: "TEST" | "PRODUCTION" }) => {
            isReadyToPay: (req: object) => Promise<{ result: boolean }>;
            createButton: (opts: {
              onClick: () => void;
              buttonColor?: "default" | "black" | "white";
              buttonType?: "buy" | "pay" | "plain";
              buttonSizeMode?: "static" | "fill";
            }) => HTMLElement;
            loadPaymentData: (req: object) => Promise<{
              paymentMethodData: {
                tokenizationData: { token: string; type: string };
                info?: { billingAddress?: Record<string, string> };
              };
              email?: string;
            }>;
          };
        };
      };
    };
  }
}

const HYP_TERMINAL = "5603776126";
const ALLOWED_CARDS = ["VISA", "MASTERCARD", "AMEX", "DISCOVER"];

function loadGPayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${GPAY_SCRIPT_SRC}"]`)) {
      const wait = () => (window.google?.payments?.api ? resolve() : setTimeout(wait, 50));
      wait();
      return;
    }
    const script = document.createElement("script");
    script.src = GPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Pay JS"));
    document.head.appendChild(script);
  });
}

export default function GooglePayButton() {
  const { items } = useCart();
  const locale = useLocale();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  const total = items.reduce((s, { product, quantity }) => s + product.price * quantity, 0);

  useEffect(() => {
    let cancelled = false;
    if (items.length === 0) return;

    (async () => {
      try {
        console.log("[GPay] loading script…");
        await loadGPayScript();
        const PC = window.google?.payments?.api?.PaymentsClient;
        if (!PC) throw new Error("Google Pay JS unavailable");

        const env = (process.env.NEXT_PUBLIC_GPAY_ENV ?? "TEST") as "TEST" | "PRODUCTION";
        console.log("[GPay] script loaded, env=", env);
        const client = new PC({ environment: env });

        const baseRequest = {
          apiVersion: 2,
          apiVersionMinor: 0,
          allowedPaymentMethods: [
            {
              type: "CARD",
              parameters: {
                allowedAuthMethods: ["CRYPTOGRAM_3DS"],
                allowedCardNetworks: ALLOWED_CARDS,
              },
              tokenizationSpecification: {
                type: "PAYMENT_GATEWAY",
                parameters: {
                  gateway: "hyp",
                  gatewayMerchantId: HYP_TERMINAL,
                },
              },
            },
          ],
        };

        const ready = await client.isReadyToPay(baseRequest);
        console.log("[GPay] isReadyToPay →", ready);
        if (cancelled) return;
        if (!ready.result) {
          setAvailable(false);
          return;
        }

        const button = client.createButton({
          buttonColor: "black",
          buttonType: "pay",
          buttonSizeMode: "fill",
          onClick: async () => {
            setError("");
            try {
              const merchantId = process.env.NEXT_PUBLIC_GPAY_MERCHANT_ID;
              if (!merchantId) throw new Error("NEXT_PUBLIC_GPAY_MERCHANT_ID manquant");

              const payment = await client.loadPaymentData({
                ...baseRequest,
                merchantInfo: { merchantId, merchantName: "Shabespresso" },
                transactionInfo: {
                  totalPriceStatus: "FINAL",
                  totalPrice: total.toFixed(2),
                  currencyCode: "ILS",
                  countryCode: "IL",
                },
                emailRequired: true,
              });

              const walletToken = payment.paymentMethodData.tokenizationData.token;
              const billing = payment.paymentMethodData.info?.billingAddress;

              const res = await fetch("/api/hyp/google-pay", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  walletToken,
                  total,
                  items,
                  locale,
                  customer: {
                    firstName: billing?.["name"]?.split(" ")[0] ?? "",
                    lastName: billing?.["name"]?.split(" ").slice(1).join(" ") ?? "",
                    email: payment.email ?? "",
                    phone: billing?.["phoneNumber"] ?? "",
                  },
                }),
              });
              const data = await res.json();
              if (data.ok) {
                router.push(`/${locale}/success?Id=${data.transactionId}&CCode=0`);
              } else {
                setError(`Paiement refusé (CCode=${data.ccode ?? "?"})`);
              }
            } catch (e) {
              const msg = e instanceof Error ? e.message : "Erreur Google Pay";
              if (!msg.includes("CANCELED")) setError(msg);
            }
          },
        });

        if (containerRef.current) {
          containerRef.current.innerHTML = "";
          containerRef.current.appendChild(button);
        }
        setAvailable(true);
      } catch (e) {
        console.error("[GPay] init failed:", e);
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Erreur Google Pay");
          setAvailable(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [items, total, locale, router]);

  const isTest = (process.env.NEXT_PUBLIC_GPAY_ENV ?? "TEST") === "TEST";

  if (available === false) {
    if (!isTest) return null;
    return (
      <p className="text-amber-600 text-xs text-center">
        Google Pay indisponible : {error || "isReadyToPay=false (browser/account non éligible)"}
      </p>
    );
  }

  return (
    <div className="w-full">
      <div ref={containerRef} className="w-full" />
      {error && <p className="text-red-500 text-xs text-center mt-2">{error}</p>}
    </div>
  );
}
