"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { WHATSAPP_URL } from "@/components/info/contact";
import { pickLocale } from "@/config/locales";
import { useRouter } from "@/lib/navigation";
import { checkoutAttemptId, type Refusal } from "@/lib/payment/checkout-client";
import { capturePayPal, createPayPalOrder, openPayment, rememberOpenPayment, type OpenPayment } from "@/lib/payment/paypal-client";
import { loadPayPal } from "@/lib/payment/paypal-sdk";

type Props = {
  clientId: string;
  /** The body of a payment request, without the attempt id. null = nothing that can be sold. */
  request: object | null;
  onRefused: (refusal: Refusal) => void;
  /** The card payment, shown below unless a PayPal payment may have gone through. */
  children: React.ReactNode;
};

type Notice = "cancelled" | "declined" | "failed";

export default function PayPalPayment({ clientId, request, onRefused, children }: Props) {
  const t = useTranslations("Payment.paypal");
  const locale = pickLocale(useLocale());
  const router = useRouter();
  const target = useRef<HTMLDivElement>(null);
  const [button, setButton] = useState<"loading" | "ready" | "absent">("loading");
  const [notice, setNotice] = useState<Notice | null>(null);
  /** From the buyer's approval to a clear answer: no other means of payment on screen. */
  const [open, setOpen] = useState<OpenPayment | null>(openPayment);
  const [checking, setChecking] = useState(false);
  /** Reloaded on an unclear payment: no button until its end is known. */
  const [resumed, setResumed] = useState(open !== null);
  const latest = useRef({ request, onRefused });
  const created = useRef<OpenPayment | null>(null);

  useEffect(() => {
    latest.current = { request, onRefused };
  }, [request, onRefused]);

  /** Returns true when PayPal should offer the buyer another card or account. */
  async function capture(payment: OpenPayment): Promise<boolean> {
    rememberOpenPayment(payment);
    setNotice(null);
    setOpen(payment);
    setChecking(true);
    const { state } = await capturePayPal(payment.paypalOrderId);
    if (state === "paid") {
      rememberOpenPayment(null);
      // That page asks the server again, so a reload shows the same confirmation.
      router.push(`/success?paypal=${encodeURIComponent(payment.paypalOrderId)}`);
      return false;
    }
    setChecking(false);
    if (state === "unknown") return false;
    rememberOpenPayment(null);
    setOpen(null);
    setResumed(false);
    setNotice(state === "declined" ? "declined" : "failed");
    return state === "declined";
  }
  const captureRef = useRef(capture);
  useEffect(() => {
    captureRef.current = capture;
  });

  useEffect(() => {
    if (resumed) return;
    let gone = false;
    let close = () => {};
    loadPayPal(clientId, locale)
      .then(async (paypal) => {
        if (gone || !target.current) return;
        const buttons = paypal.Buttons({
          style: { layout: "vertical", color: "gold", label: "paypal", height: 48 },
          async createOrder() {
            setNotice(null);
            const { request: body, onRefused: refuse } = latest.current;
            const result = body
              ? await createPayPalOrder({ ...body, attemptId: checkoutAttemptId() })
              : { refusal: { kind: "invalid" } as Refusal };
            if ("refusal" in result) {
              refuse(result.refusal);
              throw new Error("order refused"); // closes PayPal's window, then onError
            }
            created.current = result;
            return result.paypalOrderId;
          },
          async onApprove({ orderID }, actions) {
            const orderId = created.current?.paypalOrderId === orderID ? created.current.orderId : "";
            if (await captureRef.current({ paypalOrderId: orderID, orderId })) await actions.restart();
          },
          onCancel: () => setNotice("cancelled"),
          // Only the server takes money, after the approval: before it, none moved.
          onError: () => setNotice((n) => (openPayment() ? n : "failed")),
        });
        if (!buttons.isEligible()) return setButton("absent");
        close = () => void buttons.close().catch(() => {});
        await buttons.render(target.current);
        if (!gone) setButton("ready");
      })
      .catch(() => {
        if (!gone) setButton("absent");
      });
    return () => {
      gone = true;
      close();
    };
  }, [clientId, locale, resumed]);

  return (
    <>
      {open && (
        <div role={checking ? "status" : "alert"} className="mt-4 rounded-lg border border-line bg-paper p-6">
          {checking ? (
            <p>{t("checking")}</p>
          ) : (
            <>
              <p className="font-semibold">{t("unknownTitle")}</p>
              <p className="mt-2">{t("unknownText", { order: open.orderId || open.paypalOrderId })}</p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <a
                  href={`${WHATSAPP_URL}?text=${encodeURIComponent(t("message", { order: open.orderId || open.paypalOrderId }))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  {t("write")}
                </a>
                <button type="button" className="btn-secondary" onClick={() => void capture(open)}>
                  {t("checkAgain")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {button !== "absent" && (
        // Hidden, not removed: after a refusal PayPal goes on in the same window.
        <section aria-label="PayPal" className={open ? "hidden" : "mb-6 mt-4"}>
          {/* PayPal's own pages are light: its button is drawn for a light ground. */}
          <div ref={target} className="min-h-12" />
          <p role="status" className="mt-3 text-sm empty:hidden">{notice && t(notice)}</p>
          <p className="mt-6 flex items-center gap-4 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            {t("orCard")}
          </p>
        </section>
      )}
      {!open && children}
    </>
  );
}
