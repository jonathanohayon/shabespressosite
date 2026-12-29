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

export const SERIF = "Georgia,'Times New Roman',serif";

/** `rows`, `hero` and `footer` are HTML: escape every text put in them. */
export function layout(input: {
  locale: Locale;
  title: string;
  preheader: string;
  /** On the dark ground, under the logo. */
  hero?: string;
  rows: (align: "left" | "right") => string;
  footer: string;
}): string {
  const { locale, title, preheader, hero = "", rows, footer } = input;
  const dir = isRtl(locale) ? "rtl" : "ltr";
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <style>@media (max-width:480px){.pad{padding-left:22px!important;padding-right:22px!important}.photo{width:72px!important;height:72px!important}.btn{display:block!important;margin:10px 0 0!important}}</style>
  <title>${escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:#faf7f4;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1c0f08;">
  <span style="display:none!important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#faf7f4;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escape(preheader)}</span>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#faf7f4;">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 24px rgba(28,15,8,0.06);">
          <tr>
            <td class="pad" align="center" bgcolor="#1c0f08" style="padding:14px 40px ${hero ? 40 : 18}px;background:#1c0f08;background-image:radial-gradient(circle at 50% 0%,#4a2814 0%,#1c0f08 70%);">
              <img src="${ASSET_BASE_URL}${BRAND.logoPath}" alt="${BRAND.name}" width="240" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:240px;margin:0 auto;">
              ${hero}
            </td>
          </tr>
          ${rows(dir === "rtl" ? "right" : "left")}
          <tr>
            <td class="pad" align="center" style="padding:26px 40px 34px;background:#fdf6ee;border-top:1px solid #f0e4d4;">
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
