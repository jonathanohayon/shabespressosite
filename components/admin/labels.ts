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
  skipped: "Sans facture",
};

const EMAIL: Partial<typeof INVOICE> = { sent: "Envoyé", skipped: "Non envoyé" };

export const deliveryLabel = (what: "invoice" | "email", status: DeliveryStatus) =>
  what === "email" ? (EMAIL[status] ?? INVOICE[status]) : INVOICE[status];

export const needsAttention = (status: DeliveryStatus) => status === "failed" || status === "unknown";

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
