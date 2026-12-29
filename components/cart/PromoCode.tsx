"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import ShopPrice from "@/components/currency/ShopPrice";
import type { PromoRefusal } from "@/lib/coupons/client";

type Props = {
  /** The code the buyer gave and the shop knows, or null. */
  code: string | null;
  /** Why the code was refused or, next to `code`, why it does not count for this cart. */
  refusal: PromoRefusal | null;
  busy: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
};

export default function PromoCode({ code: applied, refusal, busy, onApply, onRemove }: Props) {
  const t = useTranslations("Promo");
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const clicked = useRef(false);

  useEffect(() => {
    if (open && clicked.current) input.current?.focus();
  }, [open]);

  const why = refusal && <PromoWhy {...refusal} />;

  if (applied) {
    return (
      <div className="border-t border-line py-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <p role="status">
            {t.rich(refusal ? "kept" : "applied", { code: () => <bdi className="font-semibold break-all">{applied}</bdi> })}
          </p>
          <button type="button" onClick={onRemove} aria-label={t("removeCode", { code: applied })} className="min-h-11 shrink-0 text-muted underline underline-offset-4 hover:text-ink">
            {t("remove")}
          </button>
        </div>
        <p role="alert" className="mb-2 text-danger empty:hidden">{why}</p>
      </div>
    );
  }

  const shown = open || refusal !== null;
  return (
    <div className="border-t border-line py-2">
      {!shown ? (
        <button type="button" aria-expanded={false} onClick={() => { clicked.current = true; setOpen(true); }} className="min-h-11 text-sm underline underline-offset-4 hover:text-copper">
          {t("question")}
        </button>
      ) : (
        // Not inside the checkout form: Enter applies the code and nothing else.
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) onApply(code.trim());
            else input.current?.focus();
          }}
          className="py-2"
        >
          <label htmlFor="promo-code" className="mb-1.5 block text-sm font-medium">{t("question")}</label>
          <div className="flex gap-2">
            <input
              ref={input}
              id="promo-code"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              aria-invalid={refusal !== null}
              aria-describedby="promo-refusal"
              className="h-12 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base uppercase aria-[invalid=true]:border-danger rtl:text-right"
            />
            <button type="submit" disabled={busy} className="btn-secondary shrink-0">{t(busy ? "checking" : "apply")}</button>
          </div>
          <p id="promo-refusal" role="alert" className="mt-2 text-sm text-danger empty:hidden">
            {why}
          </p>
        </form>
      )}
    </div>
  );
}

/** The reason, in a sentence. */
export function PromoWhy(refusal: PromoRefusal) {
  return useTranslations("Promo").rich(`refused.${refusal.reason}`, {
    minimum: () => <ShopPrice shekels={"minimum" in refusal ? refusal.minimum : 0} exact />,
    quantity: "quantity" in refusal ? refusal.quantity : 0,
    free: "free" in refusal ? refusal.free : 0,
    minutes: "minutes" in refusal ? refusal.minutes : 1,
  });
}
