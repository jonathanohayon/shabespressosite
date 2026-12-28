/**
 * Branded order-confirmation email renderer, used by the sender in `lib/email`.
 */

import { isRtl, pickLocale, type Locale } from "@/config/locales";
import { formatPrice } from "@/lib/format-price";
import type { PickupPoint } from "@/lib/catalog/types";
import type { OrderCoupon } from "@/lib/coupons/types";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import { escape, layout } from "./layout";
import { EMAIL_STRINGS, type EmailStrings } from "./strings";

export type RenderInput = {
  customer: Customer;
  items: CartLine[];
  total: number;
  /** Paid in dollars or euros: then no amount is shown in shekels. */
  foreign?: ForeignAmounts | null;
  coupon?: OrderCoupon | null;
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

export const money = (shekels: number): string => `₪${shekels}`;

/** What the shop typed, as HTML. A range such as 9:00–18:00 would read backwards inside Hebrew. */
const typed = (text: string): string =>
  escape(text)
    .replace(/\d[\d:.]*\s?[–-]\s?[\d:.]*\d/g, (range) => `<span dir="ltr">${range}</span>`)
    .replace(/\r?\n/g, "<br>");

/** Only the lines the shop filled in. */
function pickupDetails(t: EmailStrings, locale: Locale, point: PickupPoint, align: string): string {
  // Digits and "+" keep their order inside a Hebrew line.
  const phone = point.phone && `<a dir="ltr" href="tel:${point.phone.replace(/[^+\d]/g, "")}" style="color:#c4521a;">${escape(point.phone)}</a>`;
  const rows: [string, string][] = [
    [t.pickupAddress, typed(point.address[locale])],
    [t.pickupHours, typed(point.hours[locale])],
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

  const { foreign } = input;
  const amount = (n: number) => (foreign ? formatPrice(n, foreign.currency, locale) : money(n));
  const priceOf = ({ product }: CartLine) => (foreign ? foreign.unitPrices[product.id] : product.price);
  const subtotal = input.items.reduce((s, it) => s + priceOf(it) * it.quantity, 0);
  const shippingCost = foreign?.shippingCost ?? (input.shipping?.method === "home" ? input.shipping.cost : 0);
  const { pickupPoint: point, coupon } = input;
  const discount = (foreign ? foreign.discount : coupon?.discount) ?? 0;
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
          ${amount(priceOf(line) * line.quantity)}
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
            <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#7a5c45;">${typed(point?.instructions[locale] || t.pickupNote.replace("{city}", city))}</p>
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
        <td align="${align}" style="padding:8px 0 0;color:#7a5c45;font-size:14px;">${escape(t.shipping)} · ${escape(shippingLabel)}${coupon?.shippingWaived ? ` · ${escape(coupon.code)}` : ""}</td>
        <td align="${moneyAlign}" style="padding:8px 0 0;color:#1c0f08;font-size:14px;">${shippingCost === 0 ? "—" : amount(shippingCost)}</td>
      </tr>`
    : "";

  // The minus stays in front of the amount inside a Hebrew line.
  const discountRow =
    coupon && discount
      ? `<tr>
        <td align="${align}" style="padding:8px 0 0;color:#7a5c45;font-size:14px;">${escape(t.discount)} · ${escape(coupon.code)}</td>
        <td align="${moneyAlign}" style="padding:8px 0 0;color:#1c0f08;font-size:14px;"><span dir="ltr">−${amount(discount)}</span></td>
      </tr>`
      : "";

  const html = layout({
    locale,
    title: t.subject,
    preheader: t.preheader,
    rows: () => `<tr>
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
                  <td align="${moneyAlign}" style="padding:14px 0 0;color:#1c0f08;font-size:14px;">${amount(subtotal)}</td>
                </tr>
                ${discountRow}
                ${shippingRow}
                <tr>
                  <td align="${align}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:18px;color:#1c0f08;">${escape(t.total)}</td>
                  <td align="${moneyAlign}" style="padding:18px 0 0;border-top:1px solid rgba(196,82,26,0.18);font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:24px;color:#c4521a;">${amount(foreign?.total ?? input.total)}</td>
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
          </tr>`,
    footer: `<p style="margin:0 0 8px;font-size:13px;color:#7a5c45;">${escape(t.contact)}</p>
              <p style="margin:0;font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#9a7255;">${escape(t.footer)}</p>`,
  });

  return { subject: t.subject, html };
}
