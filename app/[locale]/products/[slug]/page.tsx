import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import AddToCartButton from "@/components/products/AddToCartButton";
import ProductGallery from "@/components/products/ProductGallery";
import ShopPrice from "@/components/currency/ShopPrice";
import LinkCoupon from "@/components/products/LinkCoupon";
import InstalmentsLine from "@/components/payment/InstalmentsLine";
import PaymentMethods from "@/components/payment/PaymentMethods";
import ProductPrice from "@/components/products/ProductPrice";
import ShabbatUse from "@/components/products/ShabbatUse";
import SopranoGuide from "@/components/products/SopranoGuide";
import StickyBuyBar from "@/components/products/StickyBuyBar";
import Accessories from "@/components/products/Accessories";
import Reassurance from "@/components/Reassurance";
import { Link } from "@/lib/navigation";
import { ACCESSORY_DELIVERY_COST } from "@/config/shipping";
import { getSellableProduct } from "@/lib/catalog";
import { getProductBySlug, localizeProduct, products } from "@/lib/products";
import { pageMetadata, productJsonLd } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; slug: string }> };

const MAIN_BUTTON_ID = "add-to-cart";

export function generateStaticParams() {
  return products.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const found = getProductBySlug(slug);
  if (!found) return {};
  const product = localizeProduct(found, locale);
  const t = await getTranslations({ locale, namespace: "ProductDetail" });
  return pageMetadata({
    locale,
    path: `/products/${slug}`,
    title: t(product.accessory ? "metaTitleAccessory" : "metaTitle", { name: product.name }),
    description: product.longDescription,
    image: product.image,
  });
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const found = await getSellableProduct(slug);
  if (!found) notFound();

  const product = localizeProduct(found, locale);
  const t = await getTranslations("ProductDetail");
  const abroad = found.deliveryAbroad;
  const jsonLd = productJsonLd({
    locale,
    slug,
    name: product.name,
    description: product.longDescription,
    images: product.images,
    price: found.price,
    available: found.available,
  });

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="container-page py-6 md:py-12">
        <Link
          href="/products"
          className="inline-flex min-h-11 items-center gap-2 text-muted transition-colors hover:text-copper"
        >
          <svg className="flip-rtl" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5m6-6-6 6 6 6" />
          </svg>
          {t("back")}
        </Link>

        <div className="mt-4 grid items-start gap-8 md:mt-6 md:grid-cols-2 md:gap-12 lg:gap-16">
          <ProductGallery images={product.images} name={product.name} />

          <div>
            <h1 className="font-display text-4xl leading-tight font-semibold lg:text-5xl">{product.name}</h1>
            <div className="mt-4">
              <ProductPrice slug={slug} className="text-3xl" exact />
              <InstalmentsLine price={found.price} />
            </div>
            <LinkCoupon slug={slug} className="mt-5" />
            <p className="mt-6 text-lg leading-relaxed text-muted">{product.longDescription}</p>

            <h2 className="mt-8 font-semibold">{t("features_title")}</h2>
            <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed marker:text-copper">
              {product.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>

            <AddToCartButton slug={slug} id={MAIN_BUTTON_ID} className="mt-8 w-full" />
            {product.accessory && (
              <p className="mt-4 text-sm text-muted">{t.rich("accessoryDelivery", { price: () => <ShopPrice shekels={ACCESSORY_DELIVERY_COST} exact /> })}</p>
            )}
            {!product.accessory && abroad !== null && (
              <p className="mt-4 text-sm text-muted">{t.rich(found.customs ? "deliveryAbroadCustoms" : "deliveryAbroad", { price: () => <ShopPrice shekels={abroad} exact /> })}</p>
            )}
            <PaymentMethods className="mt-5" />
            <Reassurance accessory={product.accessory} className="mt-5 border-t border-line pt-4" />
          </div>
        </div>

        {!product.accessory && (
          <div className="mt-14 grid items-start gap-10 md:mt-20 md:grid-cols-2 md:gap-12 lg:gap-16">
            <section aria-labelledby="specs-title">
              <h2 id="specs-title" className="font-display text-2xl font-semibold">
                {t("specs_title")}
              </h2>
              <table className="mt-4 w-full border-t border-line">
                <tbody>
                  {product.specs.map(({ label, value }) => (
                    <tr key={label} className="border-b border-line align-top">
                      <th scope="row" className="w-2/5 py-3 pe-4 text-start font-normal text-muted">
                        {label}
                      </th>
                      <td className="py-3 text-start">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <ShabbatUse tsometApproval={product.tsometApproval} />
          </div>
        )}

        {slug === "soprano-shabespresso" && (
          <>
            <SopranoGuide />
            <Accessories />
          </>
        )}
      </div>

      <StickyBuyBar slug={slug} watchId={MAIN_BUTTON_ID} />
    </div>
  );
}
