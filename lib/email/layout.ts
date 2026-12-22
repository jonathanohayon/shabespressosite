/** What every branded e-mail shares: the logo, the card and the footer. */

import { ASSET_BASE_URL, BRAND } from "@/config/brand";
import { isRtl, type Locale } from "@/config/locales";

export const escape = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** `rows` and `footer` are HTML: escape every text put in them. */
export function layout(input: {
  locale: Locale;
  title: string;
  preheader: string;
  rows: (align: "left" | "right") => string;
  footer: string;
}): string {
  const { locale, title, preheader, rows, footer } = input;
  const dir = isRtl(locale) ? "rtl" : "ltr";
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:#faf7f4;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1c0f08;">
  <span style="display:none!important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#faf7f4;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escape(preheader)}</span>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#faf7f4;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 24px rgba(28,15,8,0.06);">
          <tr>
            <td align="center" style="padding:20px 24px 16px;background:linear-gradient(135deg,#fdf6ee 0%,#f0e4d4 100%);">
              <img src="${ASSET_BASE_URL}${BRAND.logoPath}" alt="${BRAND.name}" width="240" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:240px;margin:0 auto;">
              <div style="margin:10px auto 0;height:1px;width:60px;background:#c4521a;opacity:0.4;"></div>
            </td>
          </tr>
          ${rows(dir === "rtl" ? "right" : "left")}
          <tr>
            <td align="center" style="padding:24px 40px 40px;background:#faf7f4;">
              ${footer}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
