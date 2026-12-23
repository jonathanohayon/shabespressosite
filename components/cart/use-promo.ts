"use client";

import { useRef, useState } from "react";
import { checkCoupon, type PromoRefusal } from "@/lib/coupons/client";
import type { CouponRule } from "@/lib/coupons/discount";

type Items = Parameters<typeof checkCoupon>[1];

/** The promo code of this cart. The caller works out the discount, so it follows the cart by itself. */
export function usePromo() {
  const [rule, setRule] = useState<CouponRule | null>(null);
  const [refusal, setRefusal] = useState<PromoRefusal | null>(null);
  const [busy, setBusy] = useState(false);
  /** Only the last question counts. */
  const last = useRef(0);

  return {
    rule,
    refusal,
    busy,
    async apply(code: string, items: Items) {
      const id = ++last.current;
      setBusy(true);
      const answer = await checkCoupon(code, items);
      if (id !== last.current) return;
      setBusy(false);
      setRule("rule" in answer ? answer.rule : null);
      setRefusal("rule" in answer ? null : answer);
    },
    remove() {
      last.current++;
      setBusy(false);
      setRule(null);
      setRefusal(null);
    },
  };
}
