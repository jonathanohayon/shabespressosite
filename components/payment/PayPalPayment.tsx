"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { WHATSAPP_URL } from "@/components/info/contact";
import Choice from "./Choice";
import { pickLocale } from "@/config/locales";
import { useRouter } from "@/lib/navigation";
import { checkoutAttemptId, type Refusal } from "@/lib/payment/checkout-client";
import { capturePayPal, createPayPalOrder, openPayment, rememberOpenPayment, type OpenPayment } from "@/lib/payment/paypal-client";
import { loadPayPal } from "@/lib/payment/paypal-sdk";

export type Means = "card" | "paypal";

type Props = {
  clientId: string;
  /** The body of a payment request, without the attempt id. null = nothing that can be sold. */
  request: object | null;
  onRefused: (refusal: Refusal) => void;
  means: Means;
  onMeans: (means: Means) => void;
  /** The card payment. Hidden, never removed, when PayPal is chosen: coming back would make another order. */
  children: React.ReactNode;
};

type Notice = "cancelled" | "declined" | "failed";

export default function PayPalPayment({ clientId, request, onRefused, means, onMeans, children }: Props) {
  const t = useTranslations("Payment.paypal");
  const tp = useTranslations("Payment");
  const locale = pickLocale(useLocale());
  const router = useRouter();
  const target = useRef<HTMLDivElement>(null);
  const [button, setButton] = useState<"loading" | "ready" | "absent">("loading");
  const [notice, setNotice] = useState<Notice | null>(null);
  /** From the buyer's approval to a clear answer: no other means of payment on screen. */
  const [open, setOpen] = useState<OpenPayment | null>(openPayment);
  /** Number of an order the shop already knows as paid. */
  const [paidOrder, setPaidOrder] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  /** Reloaded on an unclear payment: no button until its end is known. */
  const [resumed, setResumed] = useState(open !== null);
  /** PayPal's file is loaded for a buyer who chose PayPal, and its button is then kept. */
  const [asked, setAsked] = useState(means === "paypal");
  if (means === "paypal" && !asked) setAsked(true);
  const latest = useRef({ request, onRefused });
  const created = useRef<OpenPayment | null>(null);

  useEffect(() => {
    latest.current = { request, onRefused };
  }, [request, onRefused]);

  /** Returns true when PayPal should offer the buyer another card or account. */
  async function capture(payment: OpenPayment): Promise<boolean> {
    rememberOpenPayment(payment);
    setNotice(null);
    onMeans("paypal"); // after a reload the card is selected: the answer shows under PayPal
    setOpen(payment);
    setChecking(true);
    const result = await capturePayPal(payment.paypalOrderId);
    const { state } = result;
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
    if (result.state === "already_paid") {
      setPaidOrder(result.orderId);
      return false;
    }
    setResumed(false);
    setNotice(state === "declined" ? "declined" : "failed");
    return state === "declined";
  }
  const captureRef = useRef(capture);
  useEffect(() => {
    captureRef.current = capture;
  });

  useEffect(() => {
    if (resumed || !asked) return;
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
            if ("paid" in result) {
              setPaidOrder(result.paid);
              throw new Error("already paid"); // closes PayPal's window, then onError
            }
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
  }, [clientId, locale, resumed, asked]);

  /** Nothing can be paid here any more, or not before a clear answer. */
  const closed = open !== null || paidOrder !== null;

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
      {paidOrder && (
        <div role="alert" className="mt-4 rounded-lg border border-line bg-paper p-6">
          <p className="font-semibold">{t("alreadyPaidTitle")}</p>
          <p className="mt-2">{t("alreadyPaidText", { order: paidOrder })}</p>
          <a
            href={`${WHATSAPP_URL}?text=${encodeURIComponent(t("alreadyPaidMessage", { order: paidOrder }))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary mt-5 w-full sm:w-auto"
          >
            {t("write")}
          </a>
        </div>
      )}
      {!closed && (
        <fieldset className="mb-5 mt-4 space-y-3">
          <legend className="sr-only">{tp("methods")}</legend>
          <Choice name="payment-means" checked={means === "card"} onSelect={() => onMeans("card")} title={tp("card")} />
          <Choice name="payment-means" checked={means === "paypal"} onSelect={() => onMeans("paypal")} title="PayPal" />
        </fieldset>
      )}
      {/* Hidden, not removed: after a refusal PayPal goes on in the same window. */}
      <section aria-label="PayPal" hidden={closed || means !== "paypal"}>
        {/* Hyp's page is always opened first, and it does not tell the shop when it was paid. */}
        <p className="mb-4 text-sm">
          {t.rich("paidByCard", {
            link: (words) => (
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="text-copper underline underline-offset-4">
                {words}
              </a>
            ),
          })}
        </p>
        {button === "loading" && <p role="status" className="text-sm text-muted">{t("loading")}</p>}
        {button === "absent" && <p role="alert">{t("absent")}</p>}
        <div ref={target} />
        <p role="status" className="mt-3 text-sm empty:hidden">{notice && t(notice)}</p>
      </section>
      {!resumed && <div hidden={closed || means !== "card"}>{children}</div>}
    </>
  );
}
