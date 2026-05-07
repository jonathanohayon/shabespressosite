/**
 * Email copy in fr/en/he. Single source used by the production sender
 * and the preview route — change a phrase here, both stay in sync.
 */

import type { Locale } from "@/config/locales";

export type EmailStrings = {
  subject: string;
  preheader: string;
  greeting: string;
  intro: string;
  orderId: string;
  items: string;
  qty: string;
  subtotal: string;
  shipping: string;
  shippingPickup: string;
  shippingHome: string;
  total: string;
  shippingTo: string;
  pickupTitle: string;
  pickupNote: string;
  thanks: string;
  signature: string;
  contact: string;
  footer: string;
};

export const EMAIL_STRINGS: Record<Locale, EmailStrings> = {
  fr: {
    subject: "Merci pour votre commande chez Shabespresso ☕",
    preheader: "Confirmation de votre commande — Shabespresso",
    greeting: "Merci",
    intro:
      "Votre commande est confirmée. Nous préparons votre commande avec le plus grand soin.",
    orderId: "Commande",
    items: "Récapitulatif",
    qty: "qté",
    subtotal: "Sous-total",
    shipping: "Livraison",
    shippingPickup: "Retrait sur place — {city}",
    shippingHome: "Livraison à domicile",
    total: "Total",
    shippingTo: "Adresse de livraison",
    pickupTitle: "Point de retrait",
    pickupNote:
      "Nous vous contacterons pour fixer l’horaire de retrait à {city}.",
    thanks: "Merci de votre confiance.",
    signature: "L’équipe Shabespresso",
    contact: "Une question ? Répondez simplement à cet email.",
    footer: "Shabespresso · Aromesso · Jérusalem · Paiement sécurisé Hyp",
  },
  en: {
    subject: "Thank you for your Shabespresso order ☕",
    preheader: "Your order is confirmed — Shabespresso",
    greeting: "Thank you",
    intro: "Your order is confirmed. We are preparing your order with care.",
    orderId: "Order",
    items: "Summary",
    qty: "qty",
    subtotal: "Subtotal",
    shipping: "Shipping",
    shippingPickup: "Pickup at — {city}",
    shippingHome: "Home delivery",
    total: "Total",
    shippingTo: "Shipping address",
    pickupTitle: "Pickup location",
    pickupNote: "We will contact you to schedule pickup at {city}.",
    thanks: "Thank you for your trust.",
    signature: "The Shabespresso team",
    contact: "A question? Just reply to this email.",
    footer: "Shabespresso · Aromesso · Jerusalem · Secured by Hyp",
  },
  he: {
    subject: "תודה על ההזמנה ב-Shabespresso ☕",
    preheader: "אישור ההזמנה שלך — Shabespresso",
    greeting: "תודה",
    intro: "ההזמנה שלך אושרה. אנחנו מכינים את ההזמנה שלך בקפידה.",
    orderId: "הזמנה",
    items: "סיכום",
    qty: "כמות",
    subtotal: "סכום ביניים",
    shipping: "משלוח",
    shippingPickup: "איסוף עצמי — {city}",
    shippingHome: "משלוח עד הבית",
    total: "סה״כ",
    shippingTo: "כתובת למשלוח",
    pickupTitle: "נקודת איסוף",
    pickupNote: "ניצור איתך קשר לתיאום מועד האיסוף ב{city}.",
    thanks: "תודה על האמון.",
    signature: "צוות Shabespresso",
    contact: "שאלה? פשוט השב/י למייל הזה.",
    footer: "Shabespresso · Aromesso · ירושלים · תשלום מאובטח Hyp",
  },
};
