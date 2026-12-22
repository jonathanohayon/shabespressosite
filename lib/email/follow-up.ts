/** The e-mails sent some days after a purchase: how to use the machine, and what the buyer thinks of it. */

import type { FollowUp } from "@/config/follow-ups";
import type { Locale } from "@/config/locales";
import { products } from "@/lib/products";
import { SITE_BASE_URL } from "@/config/brand";
import homeEn from "@/messages/home/en.json";
import homeFr from "@/messages/home/fr.json";
import homeHe from "@/messages/home/he.json";
import productsEn from "@/messages/products/en.json";
import productsFr from "@/messages/products/fr.json";
import productsHe from "@/messages/products/he.json";
import { FOLLOW_UP_STRINGS } from "./follow-up-strings";
import { escape, layout } from "./layout";

/** The site's own words, so that the e-mail never says something else, above all about Shabbat. */
const SITE = {
  fr: { home: homeFr.Home, product: productsFr.ProductDetail },
  en: { home: homeEn.Home, product: productsEn.ProductDetail },
  he: { home: homeHe.Home, product: productsHe.ProductDetail },
};

const paragraph = (html: string) =>
  `<p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#4a3426;">${html}</p>`;
const heading = (text: string) =>
  `<h2 style="margin:28px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.3;color:#1c0f08;">${escape(text)}</h2>`;
const list = (tag: "ol" | "ul", items: string[]) =>
  `<${tag} style="margin:12px 0 0;padding-inline-start:22px;font-size:16px;line-height:1.6;color:#4a3426;">${items
    .map((item) => `<li style="margin:0 0 8px;">${item}</li>`)
    .join("")}</${tag}>`;

function tips(locale: Locale, productIds: string[]): string {
  const t = FOLLOW_UP_STRINGS[locale].tips;
  const { home, product: site } = SITE[locale];
  const { water, coffee, press } = home.steps;
  const machines = products.filter(({ id }) => productIds.includes(id));
  return [
    ...t.intro.map((text) => paragraph(escape(text))),
    heading(home.steps.title),
    list("ol", [water, coffee, press].map(({ title, text }) => `<strong>${escape(title)}</strong><br>${escape(text)}`)),
    heading(t.coffeeTitle),
    paragraph(escape(home.faq.coffee.a)),
    // Conditions of a halachic approval: only for the machine that has it.
    ...(machines.some((machine) => machine.tsometApproval)
      ? [heading(t.tsometTitle), list("ul", [site.tsomet_vessel, site.tsomet_gauge, site.tsomet_idle].map(escape))]
      : []),
    ...(machines.length
      ? [
          heading(t.moreTitle),
          list("ul", machines.map(({ name, slug }) =>
            `<a href="${SITE_BASE_URL}/${locale}/products/${slug}" style="color:#c4521a;">${escape(name)}</a>`)),
        ]
      : []),
    paragraph(escape(t.help)),
  ].join("");
}

export function renderFollowUp(
  kind: FollowUp,
  order: { locale: Locale; firstName: string; productIds: string[] },
  unsubscribeUrl: string,
): { subject: string; html: string } {
  const { locale, firstName, productIds } = order;
  const t = FOLLOW_UP_STRINGS[locale];
  const { subject, preheader } = t[kind];
  const body = kind === "tips"
    ? tips(locale, productIds)
    : t.review.body.map((text) => paragraph(escape(text))).join("");
  const html = layout({
    locale,
    title: subject,
    preheader,
    rows: (align) => `<tr>
            <td align="${align}" style="padding:36px 40px 40px;">
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:28px;line-height:1.25;color:#1c0f08;">${escape(t.greeting.replace("{name}", firstName))}</h1>
              ${body}
              <p style="margin:28px 0 0;font-size:15px;color:#7a5c45;">${escape(t.signature)}</p>
            </td>
          </tr>`,
    footer: `<p style="margin:0;font-size:13px;line-height:1.6;color:#7a5c45;">${escape(t.why)}<br><a href="${escape(unsubscribeUrl)}" style="color:#7a5c45;">${escape(t.unsubscribe)}</a></p>`,
  });
  return { subject, html };
}
