/**
 * Branded order-confirmation email renderer, used by the sender in `lib/email`.
 */

import { ASSET_BASE_URL, BRAND } from "@/config/brand";
import { CURRENCY_SYMBOL } from "@/config/payment";
import { isRtl, pickLocale, type Locale } from "@/config/locales";
import type { PickupPoint } from "@/lib/catalog/types";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import { EMAIL_STRINGS, type EmailStrings } from "./strings";

export type RenderInput = {
  customer: Customer;
  items: CartLine[];
  total: number;
  shipping?: ShippingChoice;
  locale: string;
  orderId: string;
  /** For a pickup order; null = only the city is known. */
  pickupPoint?: PickupPoint | null;
};

export type RenderedEmail = {
  subject: string;
  html: string;
};

export const escape = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const money = (n: number): string => `${CURRENCY_SYMBOL}${n}`;

/** Only the lines the shop filled in. */
function pickupDetails(t: EmailStrings, locale: Locale, point: PickupPoint, align: string): string {
  const lines = (text: string) => escape(text).replace(/\r?\n/g, "<br>");
  // Digits and "+" keep their order inside a Hebrew line.
  const phone = point.phone && `<a dir="ltr" href="tel:${point.phone.replace(/[^+\d]/g, "")}" style="color:#c4521a;">${escape(point.phone)}</a>`;
  const rows: [string, string][] = [
    [t.pickupAddress, lines(point.address[locale])],
    [t.pickupHours, lines(point.hours[locale])],
    [t.pickupContact, [escape(point.contact), phone].filter(Boolean).join(" · ")],
  ];
  return rows
    .filter(([, value]) => value)
    .map(
      ([label, value]) =>
        `<p align="${align}" style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#1c0f08;"><span style="color:#7a5c45;">${escape(label)}</span><br>${value}</p>`,
    )
    .join("");
}

function shippingLineLabel(t: EmailStrings, city: string, shipping?: ShippingChoice): string {
  if (!shipping) return "";
  return shipping.method === "pickup"
    ? t.shippingPickup.replace("{city}", city)
    : t.shippingHome;
}

export function renderOrderEmail(input: RenderInput): RenderedEmail {
  const locale = pickLocale(input.locale);
  const t = EMAIL_STRINGS[locale];
  const dir = isRtl(locale) ? "rtl" : "ltr";
  const align = dir === "rtl" ? "right" : "left";
  const moneyAlign = dir === "rtl" ? "left" : "right";
  const baseUrl = ASSET_BASE_URL;

  const subtotal = input.items.reduce(
    (s, it) => s + it.product.price * it.quantity,
    0,
  );
  const shippingCost =
    input.shipping?.method === "home" ? input.shipping.cost : 0;
  const { pickupPoint: point } = input;
  const cityId = input.shipping?.method === "pickup" ? input.shipping.pickupCity : "";
  const city = point?.name[locale] || cityId;
  const shippingLabel = shippingLineLabel(t, city, input.shipping);

  const itemsRows = input.items
    .map(
      (line) => `
      <tr>
        <td align="${align}" style="padding:12px 0;border-bottom:1px solid rgba(196,82,26,0.12);font-family:Georgia,'Times New Roman',serif;color:#1c0f08;font-size:15px;">
          ${escape(line.product.name)}
          <span style="color:#9a7255;font-size:13px;"> · ${t.qty} ${line.quantity}</span>
        </td>
        <td align="${moneyAlign}" style="padding:12px 0;border-bottom:1px solid rgba(196,82,26,0.12);font-family:Georgia,'Times New Roman',serif;color:#1c0f08;font-size:15px;white-space:nowrap;">
          ${money(line.product.price * line.quantity)}
        </td>
      </tr>`,
    )
    .join("");

  const addr = input.customer;

  const addressBlock =
    input.shipping?.method === "pickup"
      ? `<p style="margin:0 0 10px;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.pickupTitle)}</p>
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#fdf6ee;border-radius:14px;border:1px solid rgba(196,82,26,0.18);">
          <tr><td align="${align}" style="padding:18px 22px;">
            <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#c4521a;line-height:1.2;">📍 ${escape(city)}</p>
            ${point ? pickupDetails(t, locale, point, align) : ""}
            <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#7a5c45;">${escape(point?.instructions[locale] || t.pickupNote.replace("{city}", city)).replace(/\r?\n/g, "<br>")}</p>
            <p style="margin:14px 0 0;font-size:14px;color:#1c0f08;">${escape(addr.firstName)} ${escape(addr.lastName)} · <span style="color:#7a5c45;">${escape(addr.phone)}</span></p>
          </td></tr>
        </table>`
      : `<p style="margin:0 0 10px;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.shippingTo)}</p>
        <p style="margin:0;font-size:15px;line-height:1.7;color:#1c0f08;">
          ${escape(addr.firstName)} ${escape(addr.lastName)}<br>
          ${escape(addr.address)}<br>
          ${escape(addr.city)}${addr.zip ? ` · ${escape(addr.zip)}` : ""}<br>
          ${escape(addr.country)}<br>
          <span style="color:#7a5c45;">${escape(addr.phone)}</span>
        </p>`;

  const shippingRow = input.shipping
    ? `<tr>
        <td align="${align}" style="padding:8px 0 0;color:#7a5c45;font-size:14px;">${escape(t.shipping)} · ${escape(shippingLabel)}</td>
        <td align="${moneyAlign}" style="padding:8px 0 0;color:#1c0f08;font-size:14px;">${shippingCost === 0 ? "—" : money(shippingCost)}</td>
      </tr>`
    : "";

  const html = `<!DOCTYPE html>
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
          <tr>
            <td align="center" style="padding:20px 24px 16px;background:linear-gradient(135deg,#fdf6ee 0%,#f0e4d4 100%);">
              <img src="${baseUrl}${BRAND.logoPath}" alt="${BRAND.name}" width="240" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:240px;margin:0 auto;">
              <div style="margin:10px auto 0;height:1px;width:60px;background:#c4521a;opacity:0.4;"></div>
            </td>
          </tr>
          <tr>
            <td align="${align}" style="padding:36px 40px 8px;">
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:34px;line-height:1.2;color:#1c0f08;">
                ${escape(t.greeting)}, ${escape(addr.firstName)}.
              </h1>
              <p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#7a5c45;">${escape(t.intro)}</p>
            </td>
          </tr>
          <tr><td style="padding:24px 40px 0;"><div style="height:1px;background:linear-gradient(to right,transparent,rgba(196,82,26,0.25),transparent);"></div></td></tr>
          <tr>
            <td align="${align}" style="padding:24px 40px 0;">
              <p style="margin:0;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.orderId)}</p>
              <p style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;color:#1c0f08;">${escape(input.orderId)}</p>
            </td>
          </tr>
          <tr>
            <td align="${align}" style="padding:28px 40px 0;">
              <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.25em;text-transform:uppercase;color:#9a7255;">${escape(t.items)}</p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                ${itemsRows}
                <tr>
                  <td align="${align}" style="padding:14px 0 0;color:#7a5c45;font-size:14px;">${escape(t.subtotal)}</td>
                  <td align="${moneyAlign}" style="padding:14px 0 0;color:#1c0f08;font-size:14px;">${money(subtotal)}</td>
                </tr>
                ${shippingRow}
                <tr>
                  <td align="${align}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:18px;color:#1c0f08;">${escape(t.total)}</td>
                  <td align="${moneyAlign}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:24px;color:#c4521a;">${money(input.total)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="${align}" style="padding:32px 40px 0;">
              ${addressBlock}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:40px 40px 16px;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-style:italic;color:#1c0f08;">${escape(t.thanks)}</p>
              <p style="margin:8px 0 0;font-size:13px;color:#7a5c45;letter-spacing:0.1em;">— ${escape(t.signature)}</p>
            </td>
          </tr>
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

  return { subject: t.subject, html };
}
