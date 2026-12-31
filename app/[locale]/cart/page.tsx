"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import CountrySelect from "@/components/CountrySelect";
import HypPayIframe from "@/components/HypPayIframe";
import ExactShekels from "@/components/currency/ExactShekels";
import ShopPrice from "@/components/currency/ShopPrice";
import Price from "@/components/Price";
import Reassurance from "@/components/Reassurance";
import ConfirmFree from "@/components/cart/ConfirmFree";
import PromoCode, { PromoWhy } from "@/components/cart/PromoCode";
import { usePromo } from "@/components/cart/use-promo";
import CheckoutSteps from "@/components/payment/CheckoutSteps";
import PaymentClosed from "@/components/payment/PaymentClosed";
import AlreadyPaid from "@/components/payment/AlreadyPaid";
import TileChoice, { ShopIcon, TruckIcon } from "@/components/TileChoice";
import PaymentMethods from "@/components/payment/PaymentMethods";
import PayPalPayment from "@/components/payment/PayPalPayment";
import PaymentTiles, { type Means } from "@/components/payment/PaymentTiles";
import { payableAbroad, type ForeignCurrency } from "@/config/currencies";
import { pickLocale } from "@/config/locales";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { useCart } from "@/context/CartContext";
import { useCatalog, useRefreshCatalog } from "@/context/CatalogContext";
import { useCurrency } from "@/context/CurrencyContext";
import { inForeign, toForeign } from "@/lib/exchange-rate";
import { productName } from "@/lib/products";
import { linesOf, type Agreed, type OrderLines } from "@/lib/payment/agreed-lines";
import { applyCoupon } from "@/lib/coupons/discount";
import { savedCode } from "@/lib/coupons/link";
import { countryName } from "@/lib/countries";
import { addCustoms, customsFee, customsUnknown } from "@/lib/catalog/customs";
import { accessoriesOnly, homeDeliveryFee } from "@/lib/catalog/pricing";
import { MAX_QUANTITY } from "@/lib/cart-storage";
import PickupDetails from "@/components/pickup/PickupDetails";
import { Link } from "@/lib/navigation";
import { WHATSAPP_URL } from "@/components/info/contact";
import { isIsraeliPhone } from "@/lib/phone";
import { forgetAttempt, toCheckoutRequest, type Refusal } from "@/lib/payment/checkout-client";

type Step = "info" | "pay";
type PayProps = ComponentProps<typeof HypPayIframe>;
type Quote = Parameters<NonNullable<PayProps["onQuote"]>>[0];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Info = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  zip: string;
};
type FieldName = keyof Info;

const EMPTY_INFO: Info = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  zip: "",
};

export default function CartPage() {
  const { items, totalPrice, removeItem, updateQty, hydrated } = useCart();
  const t = useTranslations("Cart");
  const tp = useTranslations("Payment");
  const tc = useTranslations("Promo");
  const locale = useLocale();
  const catalog = useCatalog();
  const { pickupPoints, paypalClientId } = catalog;
  const refreshCatalog = useRefreshCatalog();
  const shown = useCurrency();

  const [step, setStep] = useState<Step>("info");
  const [info, setInfo] = useState<Info>(EMPTY_INFO);
  const [abroad, setAbroad] = useState(false);
  /** "" until the buyer chooses it. */
  const [countryAbroad, setCountryAbroad] = useState("");
  const country = abroad ? countryAbroad : "IL";
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  /** Set by the first try to continue: from then on every missing answer is named. */
  const [infoTried, setInfoTried] = useState(false);
  const [chosenMethod, setMethod] = useState<"pickup" | "home" | null>(null);
  /** Accessories without a machine cannot be picked up. */
  const deliveryOnly = accessoriesOnly(items.map(({ product }) => product));
  const method = deliveryOnly ? "home" : chosenMethod;
  const [pickupCity, setPickupCity] = useState("");
  const [quote, setQuote] = useState<Quote>(null);
  /** What the buyer saw when they chose to pay; a new price needs a new yes. */
  const [agreed, setAgreed] = useState<Agreed<"ILS">>({ currency: "ILS", total: 0, lines: null });
  /** The same for PayPal, when it is in another currency. null = shekels. */
  const [agreedForeign, setAgreedForeign] = useState<Agreed<ForeignCurrency> | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [means, setMeans] = useState<Means>("card");
  const [orderOpen, setOrderOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  /** A pickup is in Israel, whatever country was chosen for a delivery before. */
  const pickup = method === "pickup";
  const pickupPoint = pickupPoints.find(({ id }) => id === pickupCity);
  const deliveredTo = pickup ? "IL" : country;

  const promo = usePromo();
  const { apply: applyPromo } = promo;
  const promoRestored = useRef(false);

  // The code of a coupon link, or of an earlier visit.
  useEffect(() => {
    if (!hydrated || items.length === 0 || promoRestored.current) return;
    promoRestored.current = true;
    const saved = savedCode();
    if (saved) void applyPromo(saved);
  }, [hydrated, items, applyPromo]);

  // The cart can be reached long after the first page: prices are read again here.
  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // Move focus to the new step so keyboard and screen-reader users follow it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
    headingRef.current?.scrollIntoView({ block: "center" });
  }, [step]);

  /** Before a country is chosen, it says that customs will be added. */
  const customsToCome = method === "home" && customsUnknown(country, items.map(({ product }) => product), catalog);
  const errors = useMemo(() => {
    const e: Partial<Record<FieldName | "country", string>> = {};
    // Only what this order needs: somebody who comes to fetch it is asked for no address.
    const required: (FieldName | "country")[] = ["firstName", "lastName", "email", "phone", ...(method === "home" ? (["country", "address", "city"] as const) : [])];
    for (const name of required) if (!(name === "country" ? country : info[name].trim())) e[name] = t("errorRequired");
    if (info.email.trim() && !EMAIL_RE.test(info.email.trim())) e.email = t("errorEmail");
    if (method === "home" && abroad && !info.zip.trim()) e.zip = t("errorZipNonIL");
    // The carrier calls before it comes.
    if (method === "home" && !abroad && info.phone.trim() && !isIsraeliPhone(info.phone)) e.phone = t("errorPhoneIL");
    if (country && customsToCome) e.country = t("customsWriteUs");
    return e;
  }, [info, method, abroad, country, customsToCome, t]);
  const invalidFields = Object.keys(errors) as (keyof typeof errors)[];

  const shippingValid = method === "home" || (pickup && pickupPoint !== undefined);

  // Memoised: a new object identity would restart the payment form.
  const customer = useMemo<PayProps["customer"]>(
    () => ({
      firstName: info.firstName.trim(),
      lastName: info.lastName.trim(),
      email: info.email.trim(),
      phone: info.phone.trim(),
      address: pickup ? "" : info.address.trim(),
      city: pickup ? "" : info.city.trim(),
      country: deliveredTo,
      zip: (!pickup && abroad && info.zip.trim()) || undefined,
    }),
    [info, pickup, abroad, deliveredTo],
  );
  const shipping = useMemo<PayProps["shipping"] | null>(() => {
    if (method === "home") return { method: "home" };
    if (method === "pickup" && pickupCity) return { method: "pickup", pickupCity };
    return null;
  }, [method, pickupCity]);

  // Wait for the saved cart, so "empty" never flashes before it loads.
  if (!hydrated) return <div className="min-h-[70vh]" />;

  if (items.length === 0) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <h1 className="font-display text-3xl font-bold md:text-4xl">{t("emptyTitle")}</h1>
        <p className="mt-3 max-w-md text-muted">{t("emptyDesc")}</p>
        <Link href="/products" className="btn-primary mt-8">
          {t("seeMachines")}
        </Link>
      </div>
    );
  }

  const hasOffSale = items.some((i) => !i.available);
  const feeTo = (code: string) =>
    homeDeliveryFee(
      code,
      items.map(({ product, quantity }) => ({ id: product.id, quantity })),
      catalog,
    );
  const estimatedShipping = method === "home" ? feeTo(country) : method === "pickup" ? 0 : null;
  const ordered = items.map(({ product, quantity }) => ({ id: product.id, price: product.price, quantity }));

  /** The order at the page's own prices, in shekels, without the promo code. */
  const withoutCustoms: OrderLines = {
    currency: "ILS",
    unitPrices: Object.fromEntries(ordered.map(({ id, price }) => [id, price])),
    subtotal: totalPrice,
    shippingCost: estimatedShipping ?? 0,
    total: totalPrice + (estimatedShipping ?? 0),
  };
  const customsOn = (amounts: Parameters<typeof customsFee>[2]) => (method === "home" ? customsFee(country, ordered, amounts, catalog) : 0);
  const fullPrice = addCustoms(withoutCustoms, customsOn(withoutCustoms));
  const promoResult = promo.rule && applyCoupon(promo.rule, ordered, estimatedShipping);
  /** The code that counts for this cart. A code that does not stays in view, with the reason, and is not sent. */
  const code = promo.rule && promoResult?.ok ? promo.rule.code : null;
  const promoRefusal = promoResult && !promoResult.ok ? promoResult : promo.refusal;
  const inShekels: OrderLines = promoResult?.ok
    ? addCustoms({ currency: "ILS", ...promoResult.amounts }, customsOn(promoResult.amounts))
    : fullPrice;
  const currentTotal = inShekels.total;

  const converted = (currency: ForeignCurrency, rate: Parameters<typeof inForeign>[2], withCode = true) => {
    const discounted = withCode && promo.rule && applyCoupon(promo.rule, ordered, estimatedShipping, rate);
    const amounts = discounted && discounted.ok ? discounted.amounts : inForeign(ordered, estimatedShipping ?? 0, rate);
    const customs = (withCode ? inShekels : fullPrice).customs ?? 0;
    return { currency, ...addCustoms<Omit<OrderLines, "currency">>(amounts, toForeign(customs, rate)) };
  };
  /** The order as the buyer looks at it until the payment step. */
  const onScreen: OrderLines = shown.rate && shown.currency !== "ILS" ? converted(shown.currency, shown.rate) : inShekels;

  // PayPal takes the buyer's currency for a delivery abroad, when the server says so. Cards are always in shekels.
  const payRate = paypalClientId && payableAbroad(deliveredTo) && shown.currency !== "ILS" ? catalog.rates?.[shown.currency] : null;
  const foreign: (OrderLines & { currency: ForeignCurrency }) | null =
    payRate && shown.currency !== "ILS" ? converted(shown.currency, payRate) : null;

  const setField = (name: FieldName, value: string) => setInfo((p) => ({ ...p, [name]: value }));

  function submitInfo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hasOffSale || !shippingValid || invalidFields.length > 0) {
      setInfoTried(true);
      const first = shippingValid ? invalidFields[0] : method ? "pickup-city" : "shipping-method";
      if (first) e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setQuote(null);
    setRefusal(null);
    setAgreed({ currency: "ILS", total: currentTotal, lines: inShekels });
    setAgreedForeign(foreign && { currency: foreign.currency, total: foreign.total, lines: foreign });
    setStep("pay");
  }

  function refused(reason: Refusal) {
    // The page's own figures were out of date.
    if (reason.kind !== "payment_unavailable") void refreshCatalog();
    // The code itself may have changed since: its new rule gives the new lines.
    if (reason.kind === "price_changed" && code) void promo.apply(code);
    // The next purchase is another attempt.
    if (reason.kind === "already_paid") forgetAttempt();
    if (reason.kind !== "invalid" && reason.kind !== "payment_unavailable") setRefusal(reason);
  }

  /** The shop refused the code while the buyer was paying: they go on at the full price, with their eyes open. */
  function goOnWithoutCode() {
    promo.remove();
    setAgreed({ currency: "ILS", total: fullPrice.total, lines: fullPrice });
    if (agreedForeign && payRate) {
      const full = converted(agreedForeign.currency, payRate, false);
      setAgreedForeign({ currency: full.currency, total: full.total, lines: full });
    }
    setQuote(null);
    setRefusal(null);
  }

  function offSaleNames(reason: Refusal) {
    const ids = reason.kind === "unavailable" ? reason.productIds : [];
    const names = items.filter(({ product }) => ids.includes(product.id)).map(({ product }) => productName(product, locale));
    return { count: names.length, names: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) };
  }

  const locked = step !== "info";
  const changed = step === "pay" && refusal?.kind === "price_changed" ? refusal : null;
  /** The discount the buyer agreed to is gone: no line may still show it. */
  const codeRefused = step === "pay" && refusal?.kind === "coupon_refused";
  /** By card. The server's own figure, once it has given a link to pay. */
  const cardTotal = quote?.amount ?? agreed.total;
  // Until the payment step, the figures are in the buyer's currency.
  // At the payment step they are what is charged: they follow the means of payment chosen, and a new price its own currency.
  // They stay as agreed, whatever prices and rates do while the buyer pays.
  const asked =
    step !== "pay"
      ? onScreen
      : codeRefused
        ? fullPrice
        : changed
          ? { currency: changed.currency, total: changed.amount }
          : means === "paypal"
            ? (agreedForeign ?? agreed)
            : { currency: "ILS" as const, total: cardTotal };
  /** null = a new total whose lines are not known yet: it stands alone. */
  const lines = codeRefused ? fullPrice : step === "pay" ? linesOf(asked, agreedForeign?.lines, agreed.lines, foreign, inShekels) : onScreen;
  const { currency, total } = asked;
  /** Converted figures, not the ones that will be charged. */
  const about = step !== "pay" && currency !== "ILS";
  /** At the payment step, a total in shekels in the money the buyer has been looking at. */
  const aboutTotal =
    step === "pay" && currency === "ILS" && shown.rate && total > 0
      ? total === currentTotal && !codeRefused ? onScreen.total : toForeign(total, shown.rate)
      : null;
  const aboutLine = aboutTotal !== null && (
    <Price amount={aboutTotal} currency={shown.currency} about className="block text-end text-sm font-normal text-muted" />
  );

  const request = shipping && toCheckoutRequest(locale, items, customer, shipping, code);

  /** The means of payment, and what the chosen one needs. */
  const withMeans = (card: React.ReactNode) => {
    if (!paypalClientId) {
      return (
        <>
          <PaymentTiles paypal={false} means={means} onMeans={setMeans} />
          {card}
        </>
      );
    }
    return (
      <PayPalPayment
        clientId={paypalClientId}
        request={request && {
          ...request,
          ...(agreedForeign ? { currency: agreedForeign.currency, expectedTotal: agreedForeign.total } : { expectedTotal: agreed.total }),
        }}
        foreign={agreedForeign && { currency: agreedForeign.currency, paypal: agreedForeign.total, card: cardTotal }}
        onRefused={refused}
        means={means}
        onMeans={setMeans}
      >
        {card}
      </PayPalPayment>
    );
  };

  const field = (name: FieldName, autoComplete: string, type = "text") => (
    <Field
      name={name}
      type={type}
      label={t(name === "email" ? "emailLabel" : name)}
      autoComplete={autoComplete}
      value={info[name]}
      error={infoTried || touched[name] ? errors[name] : undefined}
      onChange={(v) => setField(name, v)}
      onBlur={() => setTouched((p) => ({ ...p, [name]: true }))}
    />
  );

  return (
    <div className="container-page py-8 md:py-14">
      <h1 className="font-display text-3xl font-bold md:text-4xl">{t("title")}</h1>

      {ONLINE_PAYMENT_OPEN && <CheckoutSteps current={step === "pay" ? "pay" : "details"} />}

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10">
        <section aria-label={t("summary")} className="card p-5 lg:order-2 lg:sticky lg:top-24">
          {/* On a phone the order folds away at the payment step, so the frame comes first. */}
          {step === "pay" && (
            <button
              type="button"
              aria-expanded={orderOpen}
              aria-controls="order-lines"
              onClick={() => setOrderOpen(!orderOpen)}
              className="-my-2 flex min-h-11 w-full items-center justify-between gap-4 lg:hidden"
            >
              <span className="underline underline-offset-4">{tp(orderOpen ? "hideOrder" : "showOrder")}</span>
              <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={orderOpen ? "rotate-180" : ""}>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
          <div id="order-lines" className={step === "pay" ? `${orderOpen ? "mt-5" : "hidden"} lg:mt-0 lg:block` : ""}>
          <ul className="divide-y divide-line">
            {items.map(({ product, quantity, available }) => (
              <li key={product.id} className="flex gap-4 py-4 first:pt-0">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-sand">
                  <Image src={product.image} alt="" fill sizes="80px" className="object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3 max-[360px]:flex-wrap max-[360px]:gap-y-1">
                    <h2 className="font-semibold leading-snug">
                      <bdi>{productName(product, locale)}</bdi>
                    </h2>
                    {lines && <Price amount={(lines.unitPrices[product.id] ?? product.price) * quantity} currency={currency} about={about} />}
                  </div>
                  {!available && <p className="mt-1 text-sm text-danger">{t("offSaleLine")}</p>}
                  {locked ? (
                    <p className="mt-1 text-sm text-muted">{t("qty", { count: quantity })}</p>
                  ) : (
                    <div className="mt-2 flex items-center justify-between gap-3 max-[360px]:flex-wrap max-[360px]:gap-y-1">
                      <div className="flex items-center rounded-lg border border-line">
                        <button
                          type="button"
                          aria-label={t("decrease", { name: productName(product, locale) })}
                          disabled={quantity <= 1}
                          onClick={() => updateQty(product.id, quantity - 1)}
                          className="h-11 w-11 text-lg disabled:text-line"
                        >
                          −
                        </button>
                        <span aria-live="polite" className="w-7 text-center tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={t("increase", { name: productName(product, locale) })}
                          disabled={quantity >= MAX_QUANTITY}
                          onClick={() => updateQty(product.id, quantity + 1)}
                          className="h-11 w-11 text-lg disabled:text-line"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={t("removeItem", { name: productName(product, locale) })}
                        onClick={() => removeItem(product.id)}
                        className="min-h-11 text-sm text-muted underline underline-offset-4 hover:text-ink"
                      >
                        {t("remove")}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {ONLINE_PAYMENT_OPEN && !locked && (
            <PromoCode code={promo.rule?.code ?? null} refusal={promoRefusal} busy={promo.busy} onApply={(text) => void promo.apply(text)} onRemove={() => promo.remove()} />
          )}

          <dl className="space-y-2 border-t border-line pt-4">
            {lines && (
              <>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t("subtotal")}</dt>
                  <dd><Price amount={lines.subtotal} currency={currency} about={about} /></dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t("shipping")}</dt>
                  <dd>
                    {step !== "pay" && estimatedShipping === null ? (
                      <span className="text-muted">{t(ONLINE_PAYMENT_OPEN ? "shippingLater" : "shippingToAgree")}</span>
                    ) : lines.shippingCost === (lines.customs ?? 0) ? (
                      t("free")
                    ) : (
                      <Price amount={lines.shippingCost - (lines.customs ?? 0)} currency={currency} about={about} />
                    )}
                  </dd>
                </div>
                {lines.customs ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{t("customs")}</dt>
                    <dd><Price amount={lines.customs} currency={currency} about={about} /></dd>
                  </div>
                ) : customsToCome && (
                  <div>
                    <dt className="sr-only">{t("customs")}</dt>
                    <dd className="text-sm text-muted">{t(country ? "customsToAsk" : "customsByCountry")}</dd>
                  </div>
                )}
                {code && !codeRefused && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{tc.rich("discount", { code: () => <bdi className="font-semibold break-all text-ink">{code}</bdi> })}</dt>
                    <dd className="text-end">
                      {lines.discount ? <Price amount={lines.discount} currency={currency} about={about} minus /> : tc("freeShipping")}
                    </dd>
                  </div>
                )}
              </>
            )}
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3 text-lg font-semibold">
              <dt>{step === "pay" ? tp("toPay") : t("total")}</dt>
              <dd>
                <Price amount={total} currency={currency} about={about} className={step === "pay" ? "text-3xl" : "text-2xl"} />
                {aboutLine}
              </dd>
            </div>
            {about && <ExactShekels shekels={currentTotal} kind={foreign ? "chargedCard" : "charged"} className="text-end" />}
          </dl>
          </div>
          {step !== "pay" && <PaymentMethods className="mt-5 border-t border-line pt-4" />}
        </section>

        <div className="card p-5 md:p-8 lg:order-1">
          {!ONLINE_PAYMENT_OPEN && (
            <PaymentClosed
              items={items.filter((i) => i.available).map(({ product, quantity }) => ({ name: productName(product, locale), quantity }))}
            />
          )}
          {ONLINE_PAYMENT_OPEN && step === "info" && (
            <form onSubmit={submitInfo} noValidate>
              <fieldset>
                <legend className="contents">
                  <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-bold outline-none">
                    {t("shippingMode")}
                  </h2>
                </legend>
                <div className="mt-5 space-y-3">
                  {deliveryOnly ? <p className="text-muted">{t("deliveryOnly")}</p> : <TileChoice
                    name="shipping-method"
                    label={t("shippingMode")}
                    value={method}
                    invalid={infoTried && !method}
                    onSelect={(key) => {
                      setMethod(key);
                      if (key === "pickup" && pickupPoints.length === 1) setPickupCity(pickupPoints[0].id);
                    }}
                    options={[
                      ...(pickupPoints.length ? [{ key: "pickup" as const, title: t("pickup"), detail: t("free"), icon: <ShopIcon /> }] : []),
                      { key: "home" as const, title: t("homeDelivery"), detail: t("homeDetail"), icon: <TruckIcon /> },
                    ]}
                  />}
                  {pickup && (
                    <>
                      <TileChoice
                        name="pickup-city"
                        label={t("pickup")}
                        value={pickupPoint?.id ?? null}
                        invalid={infoTried && !pickupPoint}
                        onSelect={setPickupCity}
                        options={pickupPoints.map(({ id, name }) => ({ key: id, title: name[pickLocale(locale)] }))}
                      />
                      <PickupDetails point={pickupPoint} className="rounded-xl border border-line bg-paper p-4" />
                    </>
                  )}
                  {method === "home" && (
                    <TileChoice
                      name="delivery-zone"
                      label={t("homeDelivery")}
                      value={abroad ? "abroad" : "israel"}
                      onSelect={(key) => setAbroad(key === "abroad")}
                      options={[
                        { key: "israel", title: countryName("IL", locale), detail: <ShopPrice shekels={feeTo("IL")} /> },
                        { key: "abroad", title: t("abroad"), detail: <ShopPrice shekels={feeTo(countryAbroad)} /> },
                      ]}
                    />
                  )}
                </div>
                {infoTried && !shippingValid && (
                  <p role="alert" className="mt-3 text-sm text-danger">
                    {t(method ? "missingCity" : "missingMethod")}
                  </p>
                )}
              </fieldset>

              <h2 className="mt-10 font-display text-2xl font-bold">{t("yourInfo")}</h2>
              <div className="mt-5 grid gap-x-4 gap-y-5 sm:grid-cols-2">
                {field("firstName", "given-name")}
                {field("lastName", "family-name")}
                {field("email", "email", "email")}
                {field("phone", "tel", "tel")}
                {method === "home" && (
                  <>
                    {abroad && (
                      <div className="sm:col-span-2">
                        <CountrySelect
                          locale={locale}
                          label={t("country")}
                          placeholder={t("chooseCountry")}
                          error={infoTried || customsToCome && country ? errors.country : undefined}
                          value={countryAbroad}
                          onChange={setCountryAbroad}
                        />
                        {customsToCome && country && (
                          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm text-copper underline underline-offset-4">
                            {t("whatsapp")}
                          </a>
                        )}
                      </div>
                    )}
                    <div className="sm:col-span-2">{field("address", "street-address")}</div>
                    {field("city", "address-level2")}
                    {abroad && field("zip", "postal-code")}
                  </>
                )}
              </div>
              {infoTried && invalidFields.length > 0 && (
                <p role="alert" className="mt-5 text-sm text-danger">
                  {t("missing", {
                    fields: invalidFields.map((n) => t(n === "email" ? "emailLabel" : n)).join(", "),
                  })}
                </p>
              )}
              {/* A new tab: the details already typed stay here. */}
              <Link href="/privacy" target="_blank" className="mt-5 inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4 hover:text-ink">
                {t("privacyLink")}
              </Link>
              {infoTried && hasOffSale && (
                <p role="alert" className="mt-5 text-sm text-danger">
                  {t("offSaleBlock")}
                </p>
              )}
              <button type="submit" className="btn-primary mt-4 w-full">
                {t("nextPay")}
                <Arrow />
              </button>
            </form>
          )}

          {step === "pay" && shipping && (
            <div>
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-bold outline-none">
                  {tp("stepPay")}
                </h2>
                <button
                  type="button"
                  onClick={() => setStep("info")}
                  className="min-h-11 text-sm text-copper underline underline-offset-4"
                >
                  {t("edit")}
                </button>
              </div>
              {/* Hyp's page does not show the amount; on a wide screen the summary beside it does. */}
              {refusal?.kind !== "already_paid" && (
                <p className="mb-2 flex items-baseline justify-between gap-4 rounded-lg bg-sand px-4 py-3 font-semibold lg:hidden">
                  {tp("toPay")}
                  <span>
                    <Price amount={total} currency={currency} className="text-3xl" />
                    {aboutLine}
                  </span>
                </p>
              )}
              {refusal ? (
                <div role="alert" className="rounded-lg border border-line bg-paper p-6 text-center">
                  {refusal.kind === "already_paid" ? (
                    <AlreadyPaid order={refusal.orderId} />
                  ) : refusal.kind === "coupon_refused" ? (
                    <>
                      <p><PromoWhy {...refusal} /></p>
                      <p className="mt-3 text-muted">{tc("without")}</p>
                      <Price amount={fullPrice.total} className="mt-1 block text-3xl" />
                      <button type="button" className="btn-primary mt-5" onClick={goOnWithoutCode}>
                        {tc("continueWithout")}
                      </button>
                    </>
                  ) : refusal.kind === "price_changed" ? (
                    <>
                      <p>{tp("priceChanged")}</p>
                      <Price amount={refusal.amount} currency={refusal.currency} className="mt-2 block text-3xl" />
                      <button
                        type="button"
                        className="btn-primary mt-5"
                        onClick={() => {
                          if (refusal.currency !== "ILS") {
                            const next = { currency: refusal.currency, total: refusal.amount };
                            setAgreedForeign({ ...next, lines: linesOf(next, foreign) });
                          } else {
                            const next = { currency: "ILS" as const, total: refusal.amount };
                            setAgreed({ ...next, lines: linesOf(next, inShekels) });
                            // PayPal answered in shekels: it no longer takes the other currency.
                            if (means === "paypal") setAgreedForeign(null);
                          }
                          setQuote(null);
                          setRefusal(null);
                        }}
                      >
                        {tp("acceptTotal")}
                      </button>
                    </>
                  ) : (
                    <>
                      <p>{tp("offSale", offSaleNames(refusal))}</p>
                      <button type="button" className="btn-primary mt-5" onClick={() => setStep("info")}>
                        {tp("editCart")}
                      </button>
                    </>
                  )}
                </div>
              ) : agreed.total === 0 ? (
                <ConfirmFree request={request && { ...request, expectedTotal: 0 }} onRefused={refused} />
              ) : (
                withMeans(
                <>
                  <HypPayIframe
                    customer={customer}
                    shipping={shipping}
                    expectedTotal={agreed.total}
                    coupon={code}
                    onQuote={setQuote}
                    onRefused={refused}
                  />
                </>,
                )
              )}
            </div>
          )}
          {step !== "pay" && <Reassurance newTab accessory={deliveryOnly} className="mt-6 border-t border-line pt-4" />}
        </div>
      </div>
    </div>
  );
}

function Arrow() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flip-rtl">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Field({
  name,
  label,
  value,
  onChange,
  onBlur,
  error,
  type,
  autoComplete,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  error?: string;
  type: string;
  autoComplete: string;
}) {
  const id = `checkout-${name}`;
  // Emails and phone numbers read left to right, in Hebrew too.
  const ltr = type === "email" || type === "tel";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        dir={ltr ? "ltr" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-12 w-full rounded-lg border bg-surface px-3 text-base text-ink ${
          ltr ? "rtl:text-right" : ""
        } ${error ? "border-danger" : "border-line"}`}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
