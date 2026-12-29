"use client";

import { useTranslations } from "next-intl";
import Price from "@/components/Price";
import TileChoice from "@/components/TileChoice";
import type { ForeignCurrency } from "@/config/currencies";
import { PAYMENT_METHODS } from "@/config/payment-methods";
import { useApplePay } from "./apple-pay";
import PaymentLogo from "./PaymentLogo";

export type Means = "card" | "googlepay" | "applepay" | "bit" | "paypal";

/** All but PayPal are paid on Hyp's page, for one and the same order. */
export const onHyp = (means: Means) => means !== "paypal";

type Props = {
  means: Means;
  onMeans: (means: Means) => void;
  /** The shop has its PayPal keys. */
  paypal: boolean;
  /** Set when PayPal takes another currency than Hyp's page, always in shekels. */
  foreign?: { currency: ForeignCurrency; paypal: number; card: number } | null;
};

/** Every means of payment is in view; one that cannot be used now is greyed out, and says why. */
export default function PaymentTiles({ means, onMeans, paypal, foreign }: Props) {
  const t = useTranslations("Payment");
  const applePay = useApplePay();
  const tile = (key: Means, title: string, off: string | false, logos: React.ReactNode) => ({
    key,
    title,
    disabled: off !== false,
    icon: <span className="flex h-8 items-center justify-center gap-1.5">{logos}</span>,
    detail: off || (foreign && (onHyp(key) ? <Price amount={foreign.card} /> : <Price amount={foreign.paypal} currency={foreign.currency} />)),
  });
  const soon = (on: boolean) => !on && t("soon");
  const logo = (id: React.ComponentProps<typeof PaymentLogo>["id"]) => <PaymentLogo id={id} decorative className="h-8" />;

  return (
    <div className="mb-6 mt-4">
      <TileChoice
        name="payment-means"
        label={t("methods")}
        value={means}
        onSelect={onMeans}
        className="grid-cols-2 *:min-h-24 *:py-3 *:first:col-span-2 sm:grid-cols-3"
        options={[
          tile("card", t("card"), false, <>{logo("visa")}{logo("mastercard")}</>),
          tile("googlepay", "Google Pay", soon(PAYMENT_METHODS.includes("googlepay")), logo("googlepay")),
          tile("applepay", "Apple Pay", soon(PAYMENT_METHODS.includes("applepay")) || (!applePay && t("appleOnly")), logo("applepay")),
          tile("paypal", "PayPal", soon(paypal), logo("paypal")),
          tile("bit", "bit", soon(PAYMENT_METHODS.includes("bit")), logo("bit")),
        ]}
      />
      {foreign && <p className="mt-3 text-sm text-muted">{t(`charged.${onHyp(means) ? "ILS" : foreign.currency}`)}</p>}
      {onHyp(means) && (
        <p className="mt-4 text-sm text-muted">
          {t("securedBy")}
          {/* Hyp's page cannot be opened on a wallet: the buyer presses its button there. */}
          {means !== "card" && <span className="mt-1 block font-semibold text-ink">{t("pressBelow", { name: means === "googlepay" ? "Google Pay" : means === "applepay" ? "Apple Pay" : "bit" })}</span>}
        </p>
      )}
    </div>
  );
}
