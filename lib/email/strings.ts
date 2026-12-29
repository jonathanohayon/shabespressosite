/**
 * Email copy in fr/en/he, used by the renderer of the order e-mails.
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
  shippingPickup: string;
  shippingHome: string;
  customs: string;
  free: string;
  total: string;
  invoiceNote: string;
  shippingTo: string;
  deliveryIsrael: string;
  deliveryAbroad: string;
  pickupTitle: string;
  /** Shown while the shop has written no instructions for the city. */
  pickupNote: string;
  /** The same, once the address or the phone is known. */
  pickupReady: string;
  directions: string;
  call: string;
  pickupAddress: string;
  pickupHours: string;
  pickupContact: string;
  /** Sent when the order leaves, or waits at the pickup point. */
  shipped: { subject: string; title: string; intro: string };
  ready: { subject: string; title: string; intro: string };
  tracking: string;
  track: string;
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
      "Votre commande est confirmée. Nous la préparons avec le plus grand soin.",
    orderId: "Commande n°",
    items: "Récapitulatif",
    qty: "qté",
    subtotal: "Sous-total",
    discount: "Remise",
    shippingPickup: "Retrait à {city}",
    shippingHome: "Livraison à domicile",
    customs: "Frais de douane",
    free: "Gratuit",
    total: "Total",
    invoiceNote: "Votre facture arrive dans un e-mail séparé.",
    shippingTo: "Adresse de livraison",
    deliveryIsrael: "Comptez environ 5 jours pour la livraison.",
    deliveryAbroad: "Nous vous écrirons pour vous donner le délai de livraison vers votre pays.",
    pickupTitle: "Point de retrait",
    pickupNote:
      "Nous vous contacterons pour fixer l’horaire de retrait à {city}.",
    pickupReady: "Merci d’appeler avant de venir, et gardez votre numéro de commande sous la main.",
    directions: "Voir l’itinéraire",
    call: "Appeler",
    pickupAddress: "Adresse",
    pickupHours: "Horaires",
    pickupContact: "Contact",
    shipped: { subject: "Votre commande est en route ☕", title: "C’est parti !", intro: "{name}, votre commande vient de partir." },
    ready: { subject: "Votre commande vous attend ☕", title: "C’est prêt !", intro: "{name}, vous pouvez venir chercher votre commande." },
    tracking: "Numéro de suivi",
    track: "Suivre mon colis",
    thanks: "Merci de votre confiance.",
    signature: "L’équipe Shabespresso",
    contact: "Une question ? Répondez simplement à cet email.",
    footer: "Shabespresso · Aromesso · Jérusalem · Paiement sécurisé",
  },
  en: {
    subject: "Thank you for your Shabespresso order ☕",
    preheader: "Your order is confirmed — Shabespresso",
    greeting: "Thank you",
    intro: "Your order is confirmed. We are preparing it with care.",
    orderId: "Order number",
    items: "Summary",
    qty: "qty",
    subtotal: "Subtotal",
    discount: "Discount",
    shippingPickup: "Pickup in {city}",
    shippingHome: "Home delivery",
    customs: "Customs fees",
    free: "Free",
    total: "Total",
    invoiceNote: "Your invoice comes in a separate e-mail.",
    shippingTo: "Shipping address",
    deliveryIsrael: "Delivery takes about 5 days.",
    deliveryAbroad: "We will write to you with the delivery time to your country.",
    pickupTitle: "Pickup location",
    pickupNote: "We will contact you to schedule pickup at {city}.",
    pickupReady: "Please call before you come, and keep your order number at hand.",
    directions: "Get directions",
    call: "Call",
    pickupAddress: "Address",
    pickupHours: "Opening hours",
    pickupContact: "Contact",
    shipped: { subject: "Your order is on its way ☕", title: "It’s on its way!", intro: "{name}, your order has just left." },
    ready: { subject: "Your order is ready ☕", title: "It’s ready!", intro: "{name}, you can come and pick up your order." },
    tracking: "Tracking number",
    track: "Track my parcel",
    thanks: "Thank you for your trust.",
    signature: "The Shabespresso team",
    contact: "A question? Just reply to this email.",
    footer: "Shabespresso · Aromesso · Jerusalem · Secure payment",
  },
  he: {
    subject: "תודה על ההזמנה ב-Shabespresso ☕",
    preheader: "אישור ההזמנה שלך — Shabespresso",
    greeting: "תודה",
    intro: "ההזמנה שלך אושרה. אנחנו מכינים אותה בקפידה.",
    orderId: "מספר הזמנה",
    items: "סיכום",
    qty: "כמות",
    subtotal: "סכום ביניים",
    discount: "הנחה",
    shippingPickup: "איסוף עצמי: {city}",
    shippingHome: "משלוח עד הבית",
    customs: "מכס",
    free: "חינם",
    total: "סה״כ",
    invoiceNote: "החשבונית נשלחת אליך במייל נפרד.",
    shippingTo: "כתובת למשלוח",
    deliveryIsrael: "המשלוח מגיע תוך כ-5 ימים.",
    deliveryAbroad: "נכתוב לך כדי לעדכן מתי המשלוח צפוי להגיע לארץ שלך.",
    pickupTitle: "נקודת איסוף",
    pickupNote: "ניצור איתך קשר לתיאום מועד האיסוף ב{city}.",
    pickupReady: "נא להתקשר לפני ההגעה, ולהחזיק את מספר ההזמנה בהישג יד.",
    directions: "הוראות הגעה",
    call: "להתקשר",
    pickupAddress: "כתובת",
    pickupHours: "שעות פתיחה",
    pickupContact: "ליצירת קשר",
    shipped: { subject: "ההזמנה שלך בדרך ☕", title: "יצאנו לדרך!", intro: "{name}, ההזמנה שלך יצאה עכשיו." },
    ready: { subject: "ההזמנה שלך מוכנה ☕", title: "זה מוכן!", intro: "{name}, אפשר לבוא לאסוף את ההזמנה." },
    tracking: "מספר מעקב",
    track: "מעקב אחר החבילה",
    thanks: "תודה על האמון.",
    signature: "צוות Shabespresso",
    contact: "שאלה? פשוט השב/י למייל הזה.",
    footer: "Shabespresso · Aromesso · ירושלים · תשלום מאובטח",
  },
};
