import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

// Each area owns its own message files; top-level namespaces must be unique.
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const files = await Promise.all([
    import(`../messages/${locale}.json`),
    import(`../messages/shell/${locale}.json`),
    import(`../messages/info/${locale}.json`),
    import(`../messages/home/${locale}.json`),
    import(`../messages/products/${locale}.json`),
    import(`../messages/cart/${locale}.json`),
    import(`../messages/payment/${locale}.json`),
  ]);

  return { locale, messages: Object.assign({}, ...files.map((f) => f.default)) };
});
