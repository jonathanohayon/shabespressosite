"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useRouter } from "@/lib/navigation";
import type { Refusal } from "@/lib/payment/checkout-client";
import { placeFreeOrder } from "@/lib/payment/free-client";

type Props = {
  /** The body of a payment request, without the attempt id. */
  request: object | null;
  onRefused: (refusal: Refusal) => void;
};

/** In place of the card and PayPal when a promo code covers the whole order. */
export default function ConfirmFree({ request, onRefused }: Props) {
  const t = useTranslations("Promo");
  const router = useRouter();
  const [state, setState] = useState<"ready" | "busy" | "failed">("ready");

  /** Two clicks before the button is drawn as busy would make two orders. */
  const sent = useRef(false);

  async function confirm() {
    if (sent.current) return;
    if (!request) return setState("failed");
    sent.current = true;
    setState("busy");
    const result = await placeFreeOrder(request);
    if ("confirmation" in result) return router.push(`/success?free=${encodeURIComponent(result.confirmation)}`);
    sent.current = false;
    setState("failed");
    onRefused(result.refusal);
  }

  return (
    <div className="rounded-lg border border-line bg-paper p-5">
      <p>{t("nothingToPay")}</p>
      <button type="button" disabled={state === "busy"} onClick={() => void confirm()} className="btn-primary mt-5 w-full">
        {t(state === "busy" ? "confirming" : "confirm")}
      </button>
      <p role="alert" className="mt-3 text-sm text-danger empty:hidden">{state === "failed" && t("confirmFailed")}</p>
    </div>
  );
}
