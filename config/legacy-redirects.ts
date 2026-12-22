/**
 * Pages of the old Wix shop. Its pages without a language were in English,
 * the others were under /fr and /he.
 */
const LEGACY: [source: string, destination: string][] = [
  ["/product-page/soprano-shabespresso", "/products/soprano-shabespresso"],
  ["/product-page/shabespresso-tenor", "/products/tenor-shabespresso"],
  ["/product-page/platinium-shabespresso", "/products/baryton-shabespresso"],
  ["/our-shops", "/shipping-returns"],
  ["/kosher-certificate", "/certificates"],
  ["/terms", "/shipping-returns"],
  ["/category/:name*", "/products"],
];

export const legacyRedirects = LEGACY.flatMap(([source, destination]) => [
  { source, destination: `/en${destination}`, permanent: true },
  { source: `/:locale(fr|en|he)${source}`, destination: `/:locale${destination}`, permanent: true },
]);
