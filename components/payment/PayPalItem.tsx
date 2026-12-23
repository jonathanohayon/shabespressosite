"use client";

import { useCatalog } from "@/context/CatalogContext";
import { PAYPAL_PATH } from "./marks";

/** Only once the server says the shop can take PayPal. */
export default function PayPalItem({ className }: { className: string }) {
  if (!useCatalog().paypalClientId) return null;
  return (
    <li className={className}>
      <svg role="img" aria-label="PayPal" viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6">
        <path d={PAYPAL_PATH} />
      </svg>
    </li>
  );
}
