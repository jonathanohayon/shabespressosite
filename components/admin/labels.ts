import type { DeliveryStatus, OrderStatus } from "@/lib/admin/types";

export const ORDER_STATUS: Record<OrderStatus, string> = {
  created: "Non confirmée",
  paid: "Payée",
  failed: "Refusée",
};

const INVOICE: Record<DeliveryStatus, string> = {
  not_due: "Sans objet",
  pending: "En cours",
  sent: "Envoyée",
  failed: "Échec",
  unknown: "Inconnu",
  skipped: "Sans facture (choix)",
};

export const deliveryLabel = (what: "invoice" | "email" | "notice", status: DeliveryStatus) =>
  what !== "invoice" && status === "sent" ? "Envoyé" : what !== "invoice" && status === "skipped" ? "Non envoyé (choix)" : INVOICE[status];

/** Said of an order handed over. */
export const HANDED = { home: "Expédiée", pickup: "Prête" };

export const needsAttention = (status: DeliveryStatus) => status === "failed" || status === "unknown";

export const PAID_WITH = { hyp: "Carte, par Hyp", paypal: "PayPal", free: "Rien à payer (coupon)" };
export const LOCALE_NAMES: Record<string, string> = { fr: "Français", en: "Anglais", he: "Hébreu" };
export const METHOD_NAMES: Record<string, string> = { home: "Livraison à domicile", pickup: "Retrait en ville" };

const countries = new Intl.DisplayNames("fr", { type: "region" });
export const countryName = (code: string) => {
  try {
    return countries.of(code) ?? code;
  } catch {
    return code;
  }
};
