import { Resend } from "resend";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";

type Locale = "fr" | "en" | "he";

type Strings = {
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
  thanks: string;
  signature: string;
  contact: string;
  footer: string;
};

const T: Record<Locale, Strings> = {
  fr: {
    subject: "Merci pour votre commande chez Shabespresso ☕",
    preheader: "Confirmation de votre commande — Shabespresso",
    greeting: "Merci",
    intro: "Votre commande est confirmée. Nous préparons vos machines avec le plus grand soin.",
    orderId: "Commande",
    items: "Récapitulatif",
    qty: "qté",
    subtotal: "Sous-total",
    shipping: "Livraison",
    shippingPickup: "Retrait sur place — {city}",
    shippingHome: "Livraison à domicile",
    total: "Total",
    shippingTo: "Adresse de livraison",
    thanks: "Merci de votre confiance.",
    signature: "L’équipe Shabespresso",
    contact: "Une question ? Répondez simplement à cet email.",
    footer: "Shabespresso · Aromesso · Jérusalem · Paiement sécurisé Hyp",
  },
  en: {
    subject: "Thank you for your Shabespresso order ☕",
    preheader: "Your order is confirmed — Shabespresso",
    greeting: "Thank you",
    intro: "Your order is confirmed. We are preparing your machines with care.",
    orderId: "Order",
    items: "Summary",
    qty: "qty",
    subtotal: "Subtotal",
    shipping: "Shipping",
    shippingPickup: "Pickup at — {city}",
    shippingHome: "Home delivery",
    total: "Total",
    shippingTo: "Shipping address",
    thanks: "Thank you for your trust.",
    signature: "The Shabespresso team",
    contact: "A question? Just reply to this email.",
    footer: "Shabespresso · Aromesso · Jerusalem · Secured by Hyp",
  },
  he: {
    subject: "תודה על ההזמנה ב-Shabespresso ☕",
    preheader: "אישור ההזמנה שלך — Shabespresso",
    greeting: "תודה",
    intro: "ההזמנה שלך אושרה. אנחנו מכינים את המכונות בקפידה.",
    orderId: "הזמנה",
    items: "סיכום",
    qty: "כמות",
    subtotal: "סכום ביניים",
    shipping: "משלוח",
    shippingPickup: "איסוף עצמי — {city}",
    shippingHome: "משלוח עד הבית",
    total: "סה״כ",
    shippingTo: "כתובת למשלוח",
    thanks: "תודה על האמון.",
    signature: "צוות Shabespresso",
    contact: "שאלה? פשוט השב/י למייל הזה.",
    footer: "Shabespresso · Aromesso · ירושלים · תשלום מאובטח Hyp",
  },
};

export type SendOrderEmailInput = {
  customer: Customer;
  items: CartLine[];
  total: number;
  shipping?: ShippingChoice;
  locale: string;
  orderId: string;
};

function pickLocale(l: string): Locale {
  return l === "en" || l === "he" ? l : "fr";
}

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderHtml(input: SendOrderEmailInput, baseUrl: string): string {
  const locale = pickLocale(input.locale);
  const t = T[locale];
  const dir = locale === "he" ? "rtl" : "ltr";
  const align = locale === "he" ? "right" : "left";

  const subtotal = input.items.reduce(
    (s, it) => s + it.product.price * it.quantity,
    0,
  );
  const shippingCost =
    input.shipping?.method === "home" ? input.shipping.cost : 0;
  const shippingLabel = input.shipping
    ? input.shipping.method === "pickup"
      ? t.shippingPickup.replace("{city}", input.shipping.pickupCity)
      : t.shippingHome
    : "";

  const itemsRows = input.items
    .map(
      (line) => `
      <tr>
        <td align="${align}" style="padding:12px 0;border-bottom:1px solid rgba(196,82,26,0.12);font-family:Georgia,'Times New Roman',serif;color:#1c0f08;font-size:15px;">
          ${escape(line.product.name)}
          <span style="color:#9a7255;font-size:13px;"> · ${t.qty} ${line.quantity}</span>
        </td>
        <td align="${locale === "he" ? "left" : "right"}" style="padding:12px 0;border-bottom:1px solid rgba(196,82,26,0.12);font-family:Georgia,'Times New Roman',serif;color:#1c0f08;font-size:15px;white-space:nowrap;">
          ₪${line.product.price * line.quantity}
        </td>
      </tr>`,
    )
    .join("");

  const addr = input.customer;

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(t.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#faf7f4;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1c0f08;">
  <span style="display:none!important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#faf7f4;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escape(t.preheader)}</span>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#faf7f4;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 24px rgba(28,15,8,0.06);">
          <!-- Header -->
          <tr>
            <td align="center" style="padding:40px 24px 24px;background:linear-gradient(135deg,#fdf6ee 0%,#f0e4d4 100%);">
              <img src="${baseUrl}/logo.png" alt="Shabespresso" width="80" height="80" style="display:block;border:0;outline:none;text-decoration:none;border-radius:50%;">
              <p style="margin:18px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:13px;letter-spacing:0.3em;text-transform:uppercase;color:#c4521a;">SHABESPRESSO</p>
            </td>
          </tr>

          <!-- Hero -->
          <tr>
            <td align="${align}" style="padding:36px 40px 8px;">
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:34px;line-height:1.2;color:#1c0f08;">
                ${escape(t.greeting)}, ${escape(addr.firstName)}.
              </h1>
              <p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#7a5c45;">
                ${escape(t.intro)}
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:24px 40px 0;">
              <div style="height:1px;background:linear-gradient(to right,transparent,rgba(196,82,26,0.25),transparent);"></div>
            </td>
          </tr>

          <!-- Order ID -->
          <tr>
            <td align="${align}" style="padding:24px 40px 0;">
              <p style="margin:0;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.orderId)}</p>
              <p style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;color:#1c0f08;">${escape(input.orderId)}</p>
            </td>
          </tr>

          <!-- Items -->
          <tr>
            <td align="${align}" style="padding:28px 40px 0;">
              <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.items)}</p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                ${itemsRows}
                <tr>
                  <td align="${align}" style="padding:14px 0 0;color:#7a5c45;font-size:14px;">${escape(t.subtotal)}</td>
                  <td align="${locale === "he" ? "left" : "right"}" style="padding:14px 0 0;color:#1c0f08;font-size:14px;">₪${subtotal}</td>
                </tr>
                ${
                  input.shipping
                    ? `<tr>
                  <td align="${align}" style="padding:8px 0 0;color:#7a5c45;font-size:14px;">${escape(t.shipping)} · ${escape(shippingLabel)}</td>
                  <td align="${locale === "he" ? "left" : "right"}" style="padding:8px 0 0;color:#1c0f08;font-size:14px;">${shippingCost === 0 ? "—" : `₪${shippingCost}`}</td>
                </tr>`
                    : ""
                }
                <tr>
                  <td align="${align}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:18px;color:#1c0f08;">${escape(t.total)}</td>
                  <td align="${locale === "he" ? "left" : "right"}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:24px;color:#c4521a;">₪${input.total}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Shipping address -->
          <tr>
            <td align="${align}" style="padding:32px 40px 0;">
              <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.shippingTo)}</p>
              <p style="margin:0;font-size:15px;line-height:1.7;color:#1c0f08;">
                ${escape(addr.firstName)} ${escape(addr.lastName)}<br>
                ${escape(addr.address)}<br>
                ${escape(addr.city)}${addr.zip ? ` · ${escape(addr.zip)}` : ""}<br>
                ${escape(addr.country)}<br>
                <span style="color:#7a5c45;">${escape(addr.phone)}</span>
              </p>
            </td>
          </tr>

          <!-- Thanks -->
          <tr>
            <td align="center" style="padding:40px 40px 16px;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-style:italic;color:#1c0f08;">${escape(t.thanks)}</p>
              <p style="margin:8px 0 0;font-size:13px;color:#7a5c45;letter-spacing:0.1em;">— ${escape(t.signature)}</p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:24px 40px 40px;background:#faf7f4;">
              <p style="margin:0 0 8px;font-size:13px;color:#7a5c45;">${escape(t.contact)}</p>
              <p style="margin:0;font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#9a7255;">${escape(t.footer)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendOrderConfirmation(input: SendOrderEmailInput) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY manquant");
  }
  const from = process.env.EMAIL_FROM || "Shabespresso <onboarding@resend.dev>";
  const baseUrl =
    process.env.EMAIL_ASSETS_BASE_URL ||
    "https://shabespresso-2026.vercel.app";

  const resend = new Resend(apiKey);
  const locale = pickLocale(input.locale);
  const html = renderHtml(input, baseUrl);

  const result = await resend.emails.send({
    from,
    to: input.customer.email,
    subject: T[locale].subject,
    html,
  });

  return result;
}
