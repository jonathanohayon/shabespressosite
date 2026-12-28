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
import Choice from "@/components/payment/Choice";
import PaymentMethods from "@/components/payment/PaymentMethods";
import PayPalPayment, { type Means } from "@/components/payment/PayPalPayment";
import { payableAbroad, type ForeignCurrency } from "@/config/currencies";
import { pickLocale } from "@/config/locales";
import { CONSENT_VERSION, CONSENT_WORDINGS } from "@/config/marketing-consent";
import { HYP_RETURNS_BUYERS, ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { useCart } from "@/context/CartContext";
import { useCatalog, useRefreshCatalog } from "@/context/CatalogContext";
import { useCurrency } from "@/context/CurrencyContext";
import { inForeign, toForeign } from "@/lib/exchange-rate";
import { linesOf, type Agreed, type OrderLines } from "@/lib/payment/agreed-lines";
import { applyCoupon } from "@/lib/coupons/discount";
import { savedCode } from "@/lib/coupons/link";
import { homeDeliveryFee } from "@/lib/catalog/pricing";
import { MAX_QUANTITY } from "@/lib/cart-storage";
import PickupDetails from "@/components/pickup/PickupDetails";
import { Link } from "@/lib/navigation";
import { forgetAttempt, toCheckoutRequest, type Refusal } from "@/lib/payment/checkout-client";

type Step = "info" | "shipping" | "pay";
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
  const [country, setCountry] = useState("IL");
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [infoTried, setInfoTried] = useState(false);
  /** Never ticked in advance, and never needed to pay. */
  const [marketing, setMarketing] = useState(false);
  const [method, setMethod] = useState<"pickup" | "home" | null>(null);
  const [pickupCity, setPickupCity] = useState("");
  const [shippingTried, setShippingTried] = useState(false);
  const [quote, setQuote] = useState<Quote>(null);
  /** What the buyer saw when they chose to pay; a new price needs a new yes. */
  const [agreed, setAgreed] = useState<Agreed<"ILS">>({ currency: "ILS", total: 0, lines: null });
  /** The same for PayPal, when it is in another currency. null = shekels. */
  const [agreedForeign, setAgreedForeign] = useState<Agreed<ForeignCurrency> | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [means, setMeans] = useState<Means>("card");
  const [offSaleTried, setOffSaleTried] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const isIsrael = country === "IL";

  const promo = usePromo();
  const { apply: applyPromo } = promo;
  const promoRestored = useRef(false);

  // The code of a coupon link, or of an earlier visit.
  useEffect(() => {
    if (!hydrated || items.length === 0 || promoRestored.current) return;
    promoRestored.current = true;
    const saved = savedCode();
    if (saved) void applyPromo(saved, items.map(({ product, quantity }) => ({ id: product.id, quantity })));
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

  const errors = useMemo(() => {
    const e: Partial<Record<FieldName, string>> = {};
    const required: FieldName[] = ["firstName", "lastName", "email", "phone", "address", "city"];
    for (const name of required) if (!info[name].trim()) e[name] = t("errorRequired");
    if (info.email.trim() && !EMAIL_RE.test(info.email.trim())) e.email = t("errorEmail");
    if (!isIsrael && !info.zip.trim()) e.zip = t("errorZipNonIL");
    return e;
  }, [info, isIsrael, t]);
  const invalidFields = Object.keys(errors) as FieldName[];

  const shippingValid = method === "home" || (method === "pickup" && isIsrael && pickupPoints.some(({ id }) => id === pickupCity));

  // Memoised: a new object identity would restart the payment form.
  const customer = useMemo<PayProps["customer"]>(
    () => ({
      firstName: info.firstName.trim(),
      lastName: info.lastName.trim(),
      email: info.email.trim(),
      phone: info.phone.trim(),
      address: info.address.trim(),
      city: info.city.trim(),
      country,
      zip: info.zip.trim() || undefined,
    }),
    [info, country],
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
  const homeCost = homeDeliveryFee(
    country,
    items.map(({ product, quantity }) => ({ id: product.id, quantity })),
    catalog,
  );
  const estimatedShipping = method === "home" ? homeCost : method === "pickup" ? 0 : null;
  const ordered = items.map(({ product, quantity }) => ({ id: product.id, price: product.price, quantity }));

  /** The order at the page's own prices, in shekels, without the promo code. */
  const fullPrice: OrderLines = {
    currency: "ILS",
    unitPrices: Object.fromEntries(ordered.map(({ id, price }) => [id, price])),
    subtotal: totalPrice,
    shippingCost: estimatedShipping ?? 0,
    total: totalPrice + (estimatedShipping ?? 0),
  };
  const promoResult = promo.rule && applyCoupon(promo.rule, ordered, estimatedShipping);
  /** The code that counts for this cart. A code that does not stays in view, with the reason, and is not sent. */
  const code = promo.rule && promoResult?.ok ? promo.rule.code : null;
  const promoRefusal = promoResult && !promoResult.ok ? promoResult : promo.refusal;
  const inShekels: OrderLines = promoResult?.ok ? { currency: "ILS", ...promoResult.amounts } : fullPrice;
  const currentTotal = inShekels.total;

  const converted = (currency: ForeignCurrency, rate: Parameters<typeof inForeign>[2], withCode = true) => {
    const discounted = withCode && promo.rule && applyCoupon(promo.rule, ordered, estimatedShipping, rate);
    return { currency, ...(discounted && discounted.ok ? discounted.amounts : inForeign(ordered, estimatedShipping ?? 0, rate)) };
  };
  /** The order as the buyer looks at it until the payment step. */
  const onScreen: OrderLines = shown.rate && shown.currency !== "ILS" ? converted(shown.currency, shown.rate) : inShekels;

  // PayPal takes the buyer's currency for a delivery abroad, when the server says so. Cards are always in shekels.
  const payRate = paypalClientId && payableAbroad(country) && shown.currency !== "ILS" ? catalog.rates?.[shown.currency] : null;
  const foreign: (OrderLines & { currency: ForeignCurrency }) | null =
    payRate && shown.currency !== "ILS" ? converted(shown.currency, payRate) : null;

  const setField = (name: FieldName, value: string) => setInfo((p) => ({ ...p, [name]: value }));

  function changeCountry(code: string) {
    setCountry(code);
    if (code === "IL") setField("zip", "");
    // Choices and prices depend on the country: pickup only exists in Israel.
    setMethod(null);
    setPickupCity("");
    setShippingTried(false);
  }

  function submitInfo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hasOffSale) {
      setOffSaleTried(true);
      return;
    }
    if (invalidFields.length > 0) {
      setInfoTried(true);
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${invalidFields[0]}"]`)?.focus();
      return;
    }
    setStep("shipping");
  }

  function submitShipping(e: React.FormEvent) {
    e.preventDefault();
    if (!shippingValid) {
      setShippingTried(true);
      return;
    }
    if (hasOffSale) {
      setOffSaleTried(true);
      setStep("info");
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
    if (reason.kind === "price_changed" && code) void promo.apply(code, ordered.map(({ id, quantity }) => ({ id, quantity })));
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
    const names = items.filter(({ product }) => ids.includes(product.id)).map(({ product }) => product.name);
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

  const request = shipping && toCheckoutRequest(locale, items, customer, shipping, marketing, code);

  /** A choice between card and PayPal, when the shop has PayPal. */
  const payPal = (card: React.ReactNode) => {
    if (!paypalClientId) return card;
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
                      <bdi>{product.name}</bdi>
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
                          aria-label={t("decrease", { name: product.name })}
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
                          aria-label={t("increase", { name: product.name })}
                          disabled={quantity >= MAX_QUANTITY}
                          onClick={() => updateQty(product.id, quantity + 1)}
                          className="h-11 w-11 text-lg disabled:text-line"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={t("removeItem", { name: product.name })}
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

          {ONLINE_PAYMENT_OPEN && (!locked || (step !== "pay" && promo.rule && !code)) && (
            <PromoCode code={promo.rule?.code ?? null} refusal={promoRefusal} busy={promo.busy} onApply={(text) => void promo.apply(text, ordered.map(({ id, quantity }) => ({ id, quantity })))} onRemove={() => promo.remove()} />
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
                    ) : lines.shippingCost === 0 ? (
                      t("free")
                    ) : (
                      <Price amount={lines.shippingCost} currency={currency} about={about} />
                    )}
                  </dd>
                </div>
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
              items={items.filter((i) => i.available).map(({ product, quantity }) => ({ name: product.name, quantity }))}
            />
          )}
          {ONLINE_PAYMENT_OPEN && step === "info" && (
            <form onSubmit={submitInfo} noValidate>
              <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-bold outline-none">
                {t("yourInfo")}
              </h2>
              <div className="mt-6 grid gap-x-4 gap-y-5 sm:grid-cols-2">
                {field("firstName", "given-name")}
                {field("lastName", "family-name")}
                {field("email", "email", "email")}
                {field("phone", "tel", "tel")}
                <div className="sm:col-span-2">{field("address", "street-address")}</div>
                {field("city", "address-level2")}
                <CountrySelect
                  locale={locale}
                  label={t("country")}
                  value={country}
                  onChange={changeCountry}
                />
                {!isIsrael && field("zip", "postal-code")}
              </div>
              {infoTried && invalidFields.length > 0 && (
                <p role="alert" className="mt-5 text-sm text-danger">
                  {t("missing", {
                    fields: invalidFields.map((n) => t(n === "email" ? "emailLabel" : n)).join(", "),
                  })}
                </p>
              )}
              <label className="mt-6 flex cursor-pointer items-start gap-3 py-2 text-sm leading-relaxed text-muted">
                <input
                  type="checkbox"
                  name="marketing"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-copper"
                />
                {/* Not in messages/: the order stores which version was read. */}
                <span>{CONSENT_WORDINGS[CONSENT_VERSION][pickLocale(locale)]}</span>
              </label>
              {/* A new tab: the details already typed stay here. */}
              <Link href="/privacy" target="_blank" className="ms-8 inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4 hover:text-ink">
                {t("privacyLink")}
              </Link>
              {offSaleTried && hasOffSale && (
                <p role="alert" className="mt-5 text-sm text-danger">
                  {t("offSaleBlock")}
                </p>
              )}
              <button type="submit" className="btn-primary mt-6 w-full">
                {t("nextShipping")}
                <Arrow />
              </button>
            </form>
          )}

          {step === "shipping" && (
            <form onSubmit={submitShipping}>
              <fieldset>
                <legend className="contents">
                  <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-bold outline-none">
                    {t("shippingMode")}
                  </h2>
                </legend>
                <div className="mt-6 space-y-3">
                  {isIsrael && pickupPoints.length > 0 && (
                    <Choice
                    name="shipping-method"
                      checked={method === "pickup"}
                      onSelect={() => setMethod("pickup")}
                      title={t("pickup")}
                      detail={pickupPoints.map(({ name }) => name[pickLocale(locale)]).join(" · ")}
                      price={t("free")}
                    />
                  )}
                  {isIsrael && method === "pickup" && (
                    <div>
                      <label htmlFor="pickup-city" className="mb-1.5 block text-sm font-medium">
                        {t("pickupCity")}
                      </label>
                      <select
                        id="pickup-city"
                        value={pickupCity}
                        onChange={(e) => setPickupCity(e.target.value)}
                        className="h-12 w-full rounded-lg border border-line bg-surface px-3 text-base"
                      >
                        <option value="">{t("selectCity")}</option>
                        {pickupPoints.map(({ id, name }) => (
                          <option key={id} value={id}>
                            {name[pickLocale(locale)]}
                          </option>
                        ))}
                      </select>
                      <PickupDetails
                        point={pickupPoints.find(({ id }) => id === pickupCity)}
                        className="mt-3 rounded-lg border border-line bg-paper p-4"
                      />
                    </div>
                  )}
                  <Choice
                    name="shipping-method"
                    checked={method === "home"}
                    onSelect={() => setMethod("home")}
                    title={t("homeDelivery")}
                    detail={isIsrael ? t("inIsrael") : t("outsideIsrael")}
                    price={<ShopPrice shekels={homeCost} />}
                  />
                </div>
              </fieldset>
              {shippingTried && !shippingValid && (
                <p role="alert" className="mt-5 text-sm text-danger">
                  {method === "pickup" ? t("missingCity") : t("missingMethod")}
                </p>
              )}
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
                <button type="button" onClick={() => setStep("info")} className="btn-secondary">
                  {t("back")}
                </button>
                <button type="submit" className="btn-primary flex-1">
                  {t("nextPay")}
                  <Arrow />
                </button>
              </div>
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
                  onClick={() => setStep("shipping")}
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
                payPal(
                <>
                  <PaymentMethods secured className="mb-5" />
                  {!HYP_RETURNS_BUYERS && (
                    <div className="mb-5 space-y-2 rounded-lg border border-line bg-paper p-4 text-sm">
                      <p>{tp(paypalClientId ? "afterCardPayment" : "afterPayment")}</p>
                      <p className="font-semibold">{tp("payOnce")}</p>
                    </div>
                  )}
                  <HypPayIframe
                    customer={customer}
                    shipping={shipping}
                    expectedTotal={agreed.total}
                    marketing={marketing}
                    coupon={code}
                    onQuote={setQuote}
                    onRefused={refused}
                  />
                </>,
                )
              )}
            </div>
          )}
          {step !== "pay" && <Reassurance newTab className="mt-6 border-t border-line pt-4" />}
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
