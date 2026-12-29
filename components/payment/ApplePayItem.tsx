"use client";

import { useApplePay } from "./apple-pay";
import PaymentLogo from "./PaymentLogo";

export default function ApplePayItem() {
  return useApplePay() ? <li><PaymentLogo id="applepay" /></li> : null;
}
