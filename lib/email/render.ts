/**
 * Branded order-confirmation email renderer, used by the sender in `lib/email`.
 */

import { ASSET_BASE_URL } from "@/config/brand";
import { isRtl, pickLocale, type Locale } from "@/config/locales";
import { customsOf } from "@/lib/invoice-lines";
import { formatPrice } from "@/lib/format-price";
import type { PickupPoint } from "@/lib/catalog/types";
import type { OrderCoupon } from "@/lib/coupons/types";
import type { ForeignAmounts } from "@/lib/exchange-rate";
import type { CartLine, Customer, ShippingChoice } from "@/lib/hyp";
import { hasDetails } from "@/lib/pickup";
import { PHONE, WHATSAPP_URL } from "@/components/info/contact";
import { escape, layout, SERIF } from "./layout";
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
  /** A free order gets no invoice, so none is announced. */
  paidWith?: "hyp" | "paypal" | "free" | null;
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

/** Small copies of the machines' photos, in `public/email`. A machine without one is shown without. */
const PHOTOS: Record<string, string> = {
  "soprano-shabespresso": "soprano",
  "tenor-shabespresso": "tenor",
  "platinium-shabespresso": "baryton",
  "soprano-glasses": "glasses",
  "soprano-capsule-adapter": "adapter",
};

const label = (text: string, color = "#9a7255") =>
  `<p style="margin:0 0 12px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${color};">${escape(text)}</p>`;

const button = (href: string, text: string, main: boolean) =>
  `<a class="btn" href="${escape(href)}" style="display:inline-block;margin:10px 4px 0;padding:13px 24px;border-radius:999px;border:1px solid #c4521a;background:${main ? "#c4521a" : "#ffffff"};color:${main ? "#ffffff" : "#a8430f"};font-size:15px;font-weight:700;text-decoration:none;text-align:center;">${escape(text)}</a>`;

const callable = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;

/** Only the lines the shop filled in. */
function pickupDetails(t: EmailStrings, locale: Locale, point: PickupPoint, align: string): string {
  // Digits and "+" keep their order inside a Hebrew line.
  const phone = point.phone && `<a dir="ltr" href="${callable(point.phone)}" style="color:#a8430f;font-weight:700;white-space:nowrap;">${escape(point.phone)}</a>`;
  const rows: [string, string][] = [
    [t.pickupAddress, typed(point.address[locale])],
    [t.pickupHours, typed(point.hours[locale])],
    [t.pickupContact, [escape(point.contact), phone].filter(Boolean).join(" · ")],
  ];
  return rows
    .filter(([, value]) => value)
    .map(
      ([name, value]) =>
        `<p align="${align}" style="margin:14px 0 0;font-size:16px;line-height:1.55;color:#1c0f08;"><span style="font-size:13px;color:#7a5c45;">${escape(name)}</span><br>${value}</p>`,
    )
    .join("");
}

function pickupBlock(t: EmailStrings, locale: Locale, point: PickupPoint | null, city: string, align: string, ready = false): string {
  const address = point?.address[locale].trim();
  const buttons = [
    address && button(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\s+/g, " "))}`, t.directions, true),
    point?.phone && button(callable(point.phone), t.call, false),
  ].filter(Boolean).join("");
  const note = point?.instructions[locale].trim() || (ready || (point && hasDetails(point)) ? t.pickupReady : t.pickupNote.replace("{city}", city));
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#fdf6ee;border-radius:18px;border:1px solid #ecd9c4;">
          <tr><td align="${align}" style="padding:24px 24px 26px;">
            ${label(t.pickupTitle, "#a8430f")}
            <p style="margin:0;font-family:${SERIF};font-size:28px;font-weight:700;color:#1c0f08;line-height:1.2;">${escape(city)}</p>
            ${point ? pickupDetails(t, locale, point, align) : ""}
            <p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#5c4332;">${typed(note)}</p>
            ${buttons && `<div align="center" style="margin:12px 0 0;text-align:center;">${buttons}</div>`}
          </td></tr>
        </table>`;
}

/** `end`: HTML under the address. */
function deliveryBlock(t: EmailStrings, locale: Locale, c: Customer, align: string, end: string): string {
  let country = c.country;
  try {
    country = new Intl.DisplayNames(locale, { type: "region" }).of(c.country) ?? c.country;
  } catch {
    // The code is still readable.
  }
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#fdf6ee;border-radius:18px;border:1px solid #ecd9c4;">
          <tr><td align="${align}" style="padding:24px;">
            ${label(t.shippingTo, "#a8430f")}
            <p style="margin:0;font-size:16px;line-height:1.65;color:#1c0f08;">
              <strong>${escape(c.firstName)} ${escape(c.lastName)}</strong><br>
              ${escape(c.address)}<br>
              ${escape(c.city)}${c.zip ? ` · ${escape(c.zip)}` : ""}<br>
              ${escape(country)}<br>
              <span dir="ltr">${escape(c.phone)}</span>
            </p>
            ${end}
          </td></tr>
        </table>`;
}

const small = (html: string) => `<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#5c4332;">${html}</p>`;

const hero = (title: string, intro: string, t: EmailStrings, orderId: string) =>
  `<h1 style="margin:6px 0 0;font-family:${SERIF};font-weight:700;font-size:36px;line-height:1.2;color:#fdf6ee;">${escape(title)}</h1>
              <p style="margin:14px auto 0;max-width:420px;font-size:16px;line-height:1.6;color:#e6d3bf;">${escape(intro)}</p>
              <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:26px auto 0;border:1px solid #c9a45c;border-radius:14px;">
                <tr><td align="center" style="padding:13px 26px 14px;">
                  <span style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#e2c57f;">${escape(t.orderId)}</span><br>
                  <strong dir="ltr" style="font-family:'Courier New',Courier,monospace;font-size:19px;line-height:1.6;letter-spacing:0.04em;color:#ffffff;">${escape(orderId)}</strong>
                </td></tr>
              </table>`;

const closing = (t: EmailStrings) => `<tr>
            <td class="pad" align="center" style="padding:40px 40px 38px;">
              <p style="margin:0;font-family:${SERIF};font-size:21px;font-style:italic;line-height:1.4;color:#1c0f08;">${escape(t.thanks)}</p>
              <p style="margin:8px 0 0;font-size:14px;color:#7a5c45;">${escape(t.signature)}</p>
            </td>
          </tr>`;

const footer = (t: EmailStrings) => `<p style="margin:0;font-size:14px;line-height:1.6;color:#5c4332;">${escape(t.contact)}</p>
              <p style="margin:6px 0 0;font-size:14px;line-height:1.6;"><a href="${WHATSAPP_URL}" style="color:#a8430f;font-weight:700;">WhatsApp</a> · <a dir="ltr" href="${PHONE.href}" style="color:#a8430f;font-weight:700;">${PHONE.display}</a></p>
              <p style="margin:16px 0 0;font-size:12px;color:#7a5c45;">${escape(t.footer)}</p>`;

/** The carrier's page as a button, or its number to copy. */
function trackingBlock(t: EmailStrings, tracking: string | null | undefined): string {
  if (!tracking) return "";
  if (/^https:\/\//i.test(tracking)) return `<div align="center" style="margin:12px 0 0;text-align:center;">${button(tracking, t.track, true)}</div>`;
  return small(`${escape(t.tracking)}<br><strong dir="ltr" style="font-size:18px;color:#1c0f08;">${escape(tracking)}</strong>`);
}

/** Sent when the shop has given the order to the carrier, or has it ready at the pickup point. */
export function renderNoticeEmail(
  input: Pick<RenderInput, "customer" | "items" | "locale" | "orderId" | "pickupPoint"> & { shipping: ShippingChoice; tracking?: string | null },
): RenderedEmail {
  const locale = pickLocale(input.locale);
  const t = EMAIL_STRINGS[locale];
  const align = isRtl(locale) ? "right" : "left";
  const { customer, shipping, pickupPoint: point = null } = input;
  const pickup = shipping.method === "pickup";
  const words = pickup ? t.ready : t.shipped;
  const html = layout({
    locale,
    title: words.subject,
    preheader: `${t.orderId} ${input.orderId}`,
    hero: hero(words.title, words.intro.replace("{name}", () => customer.firstName), t, input.orderId),
    rows: () => `<tr>
            <td class="pad" style="padding:34px 40px 0;">
              ${pickup
                ? pickupBlock(t, locale, point, point?.name[locale] || shipping.pickupCity, align, true)
                : deliveryBlock(t, locale, customer, align, trackingBlock(t, input.tracking))}
            </td>
          </tr>
          <tr>
            <td class="pad" align="${align}" style="padding:30px 40px 0;">
              ${label(t.items)}
              ${input.items.map(({ product, quantity }) => `<p style="margin:0 0 6px;font-family:${SERIF};font-size:18px;line-height:1.4;color:#1c0f08;">${escape(product.name)} <span dir="ltr" style="color:#7a5c45;">× ${quantity}</span></p>`).join("")}
            </td>
          </tr>
          ${closing(t)}`,
    footer: footer(t),
  });
  return { subject: words.subject, html };
}

export function renderOrderEmail(input: RenderInput): RenderedEmail {
  const locale = pickLocale(input.locale);
  const t = EMAIL_STRINGS[locale];
  const align = isRtl(locale) ? "right" : "left";
  const moneyAlign = isRtl(locale) ? "left" : "right";

  const { foreign, customer, coupon, pickupPoint: point = null, shipping } = input;
  const amount = (n: number) => (foreign ? formatPrice(n, foreign.currency, locale) : money(n));
  const priceOf = ({ product }: CartLine) => (foreign ? foreign.unitPrices[product.id] : product.price);
  const subtotal = input.items.reduce((s, it) => s + priceOf(it) * it.quantity, 0);
  const shippingCost = foreign?.shippingCost ?? (shipping?.method === "home" ? shipping.cost : 0);
  const customs = foreign ? (foreign.customs ?? 0) : shipping ? customsOf(shipping) : 0;
  const discount = (foreign ? foreign.discount : coupon?.discount) ?? 0;
  const pickup = shipping?.method === "pickup" ? shipping.pickupCity : null;
  const city = point?.name[locale] || pickup || "";

  const itemsRows = input.items
    .map((line) => {
      const { id, name } = line.product;
      const photo = PHOTOS[id];
      return `
              <tr>
                ${photo ? `<td class="photo" width="96" style="width:96px;padding:12px 0;"><img class="photo" src="${ASSET_BASE_URL}/email/${photo}.jpg" alt="" width="96" height="96" style="display:block;width:96px;height:96px;border-radius:14px;border:0;"></td>` : ""}
                <td${photo ? "" : ' colspan="2"'} align="${align}" style="padding:12px 16px;font-family:${SERIF};color:#1c0f08;font-size:18px;line-height:1.35;">
                  ${escape(name)}<br>
                  <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#7a5c45;font-size:14px;">${escape(t.qty)} ${line.quantity}</span>
                </td>
                <td align="${moneyAlign}" style="padding:12px 0;font-family:${SERIF};color:#1c0f08;font-size:18px;white-space:nowrap;">${amount(priceOf(line) * line.quantity)}</td>
              </tr>`;
    })
    .join("");

  const sum = (name: string, value: string) => `
              <tr>
                <td align="${align}" style="padding:6px 0;color:#7a5c45;font-size:15px;">${name}</td>
                <td align="${moneyAlign}" style="padding:6px 0;color:#1c0f08;font-size:15px;white-space:nowrap;">${value}</td>
              </tr>`;
  const how = pickup !== null ? t.shippingPickup.replace("{city}", city) : t.shippingHome;
  const sums = [
    sum(escape(t.subtotal), amount(subtotal)),
    // The minus stays in front of the amount inside a Hebrew line.
    coupon && discount ? sum(`${escape(t.discount)} · ${escape(coupon.code)}`, `<span dir="ltr">−${amount(discount)}</span>`) : "",
    shipping ? sum(`${escape(how)}${coupon?.shippingWaived ? ` · ${escape(coupon.code)}` : ""}`, shippingCost === customs ? escape(t.free) : amount(shippingCost - customs)) : "",
    customs ? sum(escape(t.customs), amount(customs)) : "",
  ].join("");

  const html = layout({
    locale,
    title: t.subject,
    preheader: `${t.orderId} ${input.orderId} · ${t.preheader}`,
    hero: hero(`${t.greeting}, ${customer.firstName}.`, t.intro, t, input.orderId),
    rows: () => `<tr>
            <td class="pad" style="padding:34px 40px 0;">
              ${pickup !== null ? pickupBlock(t, locale, point, city, align) : deliveryBlock(t, locale, customer, align, small(escape(customer.country === "IL" ? t.deliveryIsrael : t.deliveryAbroad)))}
            </td>
          </tr>
          <tr>
            <td class="pad" align="${align}" style="padding:36px 40px 0;">
              ${label(t.items)}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">${itemsRows}
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top:12px;border-top:1px solid #ecd9c4;">
                <tr><td colspan="2" style="height:10px;font-size:0;line-height:0;">&nbsp;</td></tr>${sums}
                <tr>
                  <td align="${align}" style="padding:14px 0 0;font-family:${SERIF};font-weight:700;font-size:20px;color:#1c0f08;">${escape(t.total)}</td>
                  <td align="${moneyAlign}" style="padding:14px 0 0;font-family:${SERIF};font-weight:700;font-size:28px;color:#c4521a;white-space:nowrap;">${amount(foreign?.total ?? input.total)}</td>
                </tr>
              </table>
              ${input.paidWith === "free" ? "" : `<p style="margin:16px 0 0;font-size:14px;line-height:1.6;color:#7a5c45;">${escape(t.invoiceNote)}</p>`}
            </td>
          </tr>
          ${closing(t)}`,
    footer: footer(t),
  });

  return { subject: t.subject, html };
}
