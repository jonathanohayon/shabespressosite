/**
 * Email copy in fr/en/he, used by the order-confirmation renderer.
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
  discount: string;
  shipping: string;
  shippingPickup: string;
  shippingHome: string;
  total: string;
  shippingTo: string;
  pickupTitle: string;
  /** Shown while the shop has written no instructions for the city. */
  pickupNote: string;
  pickupAddress: string;
  pickupHours: string;
  pickupContact: string;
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
    discount: "Remise",
    shipping: "Livraison",
    shippingPickup: "Retrait sur place — {city}",
    shippingHome: "Livraison à domicile",
    total: "Total",
    shippingTo: "Adresse de livraison",
    pickupTitle: "Point de retrait",
    pickupNote:
      "Nous vous contacterons pour fixer l’horaire de retrait à {city}.",
    pickupAddress: "Adresse",
    pickupHours: "Horaires",
    pickupContact: "Contact",
    thanks: "Merci de votre confiance.",
    signature: "L’équipe Shabespresso",
    contact: "Une question ? Répondez simplement à cet email.",
    footer: "Shabespresso · Aromesso · Jérusalem · Paiement sécurisé",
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
    discount: "Discount",
    shipping: "Shipping",
    shippingPickup: "Pickup at — {city}",
    shippingHome: "Home delivery",
    total: "Total",
    shippingTo: "Shipping address",
    pickupTitle: "Pickup location",
    pickupNote: "We will contact you to schedule pickup at {city}.",
    pickupAddress: "Address",
    pickupHours: "Opening hours",
    pickupContact: "Contact",
    thanks: "Thank you for your trust.",
    signature: "The Shabespresso team",
    contact: "A question? Just reply to this email.",
    footer: "Shabespresso · Aromesso · Jerusalem · Secure payment",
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
    discount: "הנחה",
    shipping: "משלוח",
    shippingPickup: "איסוף עצמי — {city}",
    shippingHome: "משלוח עד הבית",
    total: "סה״כ",
    shippingTo: "כתובת למשלוח",
    pickupTitle: "נקודת איסוף",
    pickupNote: "ניצור איתך קשר לתיאום מועד האיסוף ב{city}.",
    pickupAddress: "כתובת",
    pickupHours: "שעות פתיחה",
    pickupContact: "ליצירת קשר",
    thanks: "תודה על האמון.",
    signature: "צוות Shabespresso",
    contact: "שאלה? פשוט השב/י למייל הזה.",
    footer: "Shabespresso · Aromesso · ירושלים · תשלום מאובטח",
  },
};
