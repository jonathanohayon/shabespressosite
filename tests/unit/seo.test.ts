import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { products } from "@/lib/products";

const BASE = "https://shop.example";

let seo: typeof import("@/lib/seo");
let sitemap: typeof import("@/app/sitemap").default;
let robots: typeof import("@/app/robots").default;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", BASE);
  vi.resetModules();
  seo = await import("@/lib/seo");
  sitemap = (await import("@/app/sitemap")).default;
  robots = (await import("@/app/robots")).default;
});

afterAll(() => vi.unstubAllEnvs());

describe("pageMetadata", () => {
  it("gives canonical, hreflang and Open Graph for a page", () => {
    const meta = seo.pageMetadata({
      locale: "he",
      path: "/faq",
      title: "FAQ",
      description: "Questions",
      image: "/soprano.jpg",
    });
    expect(meta).toEqual({
      title: "FAQ",
      description: "Questions",
      alternates: {
        canonical: `${BASE}/he/faq`,
        languages: {
          fr: `${BASE}/fr/faq`,
          en: `${BASE}/en/faq`,
          he: `${BASE}/he/faq`,
          "x-default": `${BASE}/fr/faq`,
        },
      },
      openGraph: {
        type: "website",
        siteName: "Shabespresso",
        title: "FAQ",
        description: "Questions",
        url: `${BASE}/he/faq`,
        locale: "he_IL",
        alternateLocale: ["fr_FR", "en_US"],
        images: [`${BASE}/soprano.jpg`],
      },
    });
  });

  it("handles home and falls back to the logo", () => {
    const meta = seo.pageMetadata({ locale: "fr", path: "", title: "t", description: "d" });
    expect(meta.alternates?.canonical).toBe(`${BASE}/fr`);
    expect(meta.openGraph?.images).toEqual([`${BASE}/logo.png`]);
  });
});

describe("productJsonLd", () => {
  it("describes the product with an ILS offer and only the data we have", () => {
    const url = `${BASE}/en/products/soprano`;
    expect(
      seo.productJsonLd({
        locale: "en",
        slug: "soprano",
        name: "Soprano",
        description: "Manual espresso machine",
        images: ["/soprano.jpg", "/soprano-video.mp4"],
        price: 295,
      }),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Soprano",
      description: "Manual espresso machine",
      image: [`${BASE}/soprano.jpg`],
      url,
      offers: { "@type": "Offer", url, price: 295, priceCurrency: "ILS" },
    });
  });

  it("tells search engines when a machine is off sale", () => {
    const base = { locale: "fr", slug: "soprano", name: "Soprano", description: "", images: [], price: 295 };
    const offers = (available: boolean) =>
      (seo.productJsonLd({ ...base, available }) as { offers: Record<string, unknown> }).offers;
    expect(offers(false).availability).toBe("https://schema.org/OutOfStock");
    expect(offers(true)).not.toHaveProperty("availability");
  });
});

describe("sitemap", () => {
  it("lists every public page in the three locales, and nothing else", () => {
    const paths = [
      "",
      "/products",
      ...products.map((p) => `/products/${p.slug}`),
      "/shipping-returns",
      "/faq",
      "/certificates",
      "/contact",
      "/about", "/privacy",
    ];
    const expected = paths.flatMap((p) => ["fr", "en", "he"].map((l) => `${BASE}/${l}${p}`));
    expect(products.length).toBeGreaterThan(0);
    expect(sitemap().map((e) => e.url).sort()).toEqual(expected.sort());
  });

  it("gives alternates and no invented date", () => {
    const entry = sitemap().find((e) => e.url === `${BASE}/en/about`);
    expect(entry).toEqual({
      url: `${BASE}/en/about`,
      alternates: {
        languages: {
          fr: `${BASE}/fr/about`,
          en: `${BASE}/en/about`,
          he: `${BASE}/he/about`,
          "x-default": `${BASE}/fr/about`,
        },
      },
    });
  });
});

describe("robots", () => {
  it("hides the API, admin, cart and success pages and links the sitemap", () => {
    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/fr/cart",
          "/fr/success",
          "/en/cart",
          "/en/success",
          "/he/cart",
          "/he/success",
        ],
      },
      sitemap: `${BASE}/sitemap.xml`,
    });
  });
});
