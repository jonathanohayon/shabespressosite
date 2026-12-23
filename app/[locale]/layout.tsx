import type { Metadata } from "next";
import Script from "next/script";
import { Playfair_Display, Inter, Frank_Ruhl_Libre, Heebo } from "next/font/google";
import "../globals.css";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import Banner from "@/components/Banner";
import { CartProvider } from "@/context/CartContext";
import { CatalogProvider } from "@/context/CatalogContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { HOLD_PRICES_SCRIPT } from "@/lib/currency-choice";
import { getPublicCatalog } from "@/lib/catalog";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const inter    = Inter({ variable: "--font-inter", subsets: ["latin"] });
// Loaded on demand: only /he references them, so Latin pages do not preload them.
const frank = Frank_Ruhl_Libre({ variable: "--font-frank", subsets: ["hebrew", "latin"], preload: false });
const heebo = Heebo({ variable: "--font-heebo", subsets: ["hebrew", "latin"], preload: false });

/** Pages follow the catalogue: a sale starts and ends without a deployment. */
export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("title"), description: t("description") };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // Lets every page be prerendered instead of rendered on each request.
  setRequestLocale(locale);

  const [messages, catalog] = await Promise.all([getMessages(), getPublicCatalog()]);
  const dir = locale === "he" ? "rtl" : "ltr";

  return (
    // The script below adds an attribute before React starts.
    <html suppressHydrationWarning lang={locale} dir={dir} data-scroll-behavior="smooth" className={`${playfair.variable} ${inter.variable} ${frank.variable} ${heebo.variable} h-full`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HOLD_PRICES_SCRIPT }} />
        <Script
          src="https://pps.creditguard.co.il/plugins/applePayOnIframe.js"
          strategy="beforeInteractive"
        />
      </head>
      <body className="min-h-full flex flex-col bg-paper text-ink">
        <NextIntlClientProvider messages={messages}>
          <CatalogProvider catalog={catalog}>
            <CurrencyProvider>
            <CartProvider>
              <Banner />
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
              <WhatsAppButton />
            </CartProvider>
            </CurrencyProvider>
          </CatalogProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
