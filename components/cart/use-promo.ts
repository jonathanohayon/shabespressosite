"use client";

import { useCallback, useRef, useState } from "react";
import { checkCoupon, type PromoRefusal } from "@/lib/coupons/client";
import type { CouponRule } from "@/lib/coupons/discount";
import { forgetCode, saveCode } from "@/lib/coupons/link";

type Items = Parameters<typeof checkCoupon>[1];

/** Asking again would give the same answer. */
const DEAD: PromoRefusal["reason"][] = ["not_valid", "expired", "used_up"];

/** The promo code of this cart. The caller works out the discount, so it follows the cart by itself. */
export function usePromo() {
  const [rule, setRule] = useState<CouponRule | null>(null);
  const [refusal, setRefusal] = useState<PromoRefusal | null>(null);
  const [busy, setBusy] = useState(false);
  /** Only the last question counts. */
  const last = useRef(0);

  const apply = useCallback(async (code: string, items: Items) => {
    const id = ++last.current;
    setBusy(true);
    const answer = await checkCoupon(code, items);
    if (id !== last.current) return;
    setBusy(false);
    setRule("rule" in answer ? answer.rule : null);
    setRefusal("rule" in answer ? null : answer);
    if ("rule" in answer) saveCode(answer.rule.code);
    else if (DEAD.includes(answer.reason)) forgetCode();
  }, []);

  return {
    rule,
    refusal,
    busy,
    apply,
    remove() {
      last.current++;
      forgetCode();
      setBusy(false);
      setRule(null);
      setRefusal(null);
    },
  };
}
