"use client";

import { useCatalog } from "@/context/CatalogContext";
import PaymentLogo from "./PaymentLogo";

/** Only once the server says the shop can take PayPal. */
export default function PayPalItem() {
  return useCatalog().paypalClientId ? <li><PaymentLogo id="paypal" /></li> : null;
}
