"use client";

import { useCart } from "@/context/CartContext";
import { Link } from "@/lib/navigation";
import Image from "next/image";
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";
import HypPayIframe from "@/components/HypPayIframe";
import CountrySelect from "@/components/CountrySelect";
import type { Customer, ShippingChoice } from "@/lib/hyp";

type Step = "review" | "info" | "shipping" | "pay";
type PickupCity = "Jerusalem" | "Ashdod" | "Netanya";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function CartPage() {
  const { items, totalPrice, removeItem, updateQty } = useCart();
  const t = useTranslations("Cart");
  const locale = useLocale();

  const [step, setStep] = useState<Step>("review");

  const [info, setInfo] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    countryCode: "IL",
    zip: "",
  });
  const isIsrael = info.countryCode === "IL";

  const [shippingMethod, setShippingMethod] = useState<"pickup" | "home" | null>(null);
  const [pickupCity, setPickupCity] = useState<PickupCity | "">("");

  const shippingCost = useMemo(() => {
    if (shippingMethod === "pickup") return 0;
    if (shippingMethod === "home") return isIsrael ? 35 : 75;
    return 0;
  }, [shippingMethod, isIsrael]);

  const grandTotal = totalPrice + shippingCost;

  const infoErrors = useMemo(() => {
    const e: Record<string, string> = {};
    const req = t("errorRequired");
    if (!info.firstName.trim()) e.firstName = req;
    if (!info.lastName.trim()) e.lastName = req;
    if (!info.email.trim()) e.email = req;
    else if (!EMAIL_RE.test(info.email)) e.email = t("errorEmail");
    if (!info.phone.trim()) e.phone = req;
    if (!info.address.trim()) e.address = req;
    if (!info.city.trim()) e.city = req;
    if (!info.countryCode) e.country = req;
    if (!isIsrael && !info.zip.trim()) e.zip = t("errorZipNonIL");
    return e;
  }, [info, isIsrael, t]);

  const infoValid = Object.keys(infoErrors).length === 0;
  const shippingValid =
    shippingMethod === "home" || (shippingMethod === "pickup" && pickupCity !== "");

  const customer: Customer = {
    firstName: info.firstName.trim(),
    lastName: info.lastName.trim(),
    email: info.email.trim(),
    phone: info.phone.trim(),
    address: info.address.trim(),
    city: info.city.trim(),
    country: info.countryCode,
    zip: info.zip.trim() || undefined,
  };

  const shippingChoice: ShippingChoice | null =
    shippingMethod === "pickup" && pickupCity
      ? { method: "pickup", pickupCity, cost: 0 }
      : shippingMethod === "home"
        ? { method: "home", cost: shippingCost }
        : null;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center pt-24">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="text-center px-4"
        >
          <p className="text-6xl mb-8">☕</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-4">
            {t("emptyTitle")}
          </h1>
          <p className="text-[#7a5c45] mb-10">{t("emptyDesc")}</p>
          <Link href="/products" className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase">
            {t("seeMachines")}
          </Link>
        </motion.div>
      </div>
    );
  }

  const itemsLocked = step !== "review";

  return (
    <div className="min-h-screen bg-white pt-24">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <p className="text-[#c4521a] text-xs tracking-[0.3em] uppercase mb-3">{t("tag")}</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-12">
            {t("title")}
          </h1>
        </motion.div>

        <div className="space-y-4 mb-10">
          <AnimatePresence>
            {items.map(({ product, quantity }) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20, height: 0 }}
                transition={{ duration: 0.4 }}
                className="card-luxury rounded-2xl p-6 flex items-center gap-6"
              >
                <div className="bg-[#faf7f4] rounded-xl w-20 h-20 relative flex-shrink-0 overflow-hidden border border-[rgba(196,82,26,0.08)]">
                  <Image src={product.image} alt={product.name} fill className="object-cover" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-[family-name:var(--font-playfair)] font-bold text-[#1c0f08] text-lg truncate">
                    {product.name}
                  </h3>
                  <p className="text-[#7a5c45] text-sm mt-1">₪{product.price} {t("perUnit")}</p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => updateQty(product.id, quantity - 1)}
                    disabled={itemsLocked}
                    className="w-8 h-8 rounded-full border border-[rgba(196,82,26,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    −
                  </button>
                  <span className="text-[#1c0f08] font-medium w-6 text-center">{quantity}</span>
                  <button
                    onClick={() => updateQty(product.id, quantity + 1)}
                    disabled={itemsLocked}
                    className="w-8 h-8 rounded-full border border-[rgba(196,82,26,0.2)] text-[#c4521a] flex items-center justify-center hover:bg-[#c4521a]/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>

                <div className="text-right min-w-[90px]">
                  <p className="shimmer font-[family-name:var(--font-playfair)] font-bold text-xl">₪{product.price * quantity}</p>
                  {!itemsLocked && (
                    <button
                      onClick={() => removeItem(product.id)}
                      className="text-xs text-[#9a7255] hover:text-red-400 mt-1 transition-colors"
                    >
                      {t("remove")}
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="card-luxury rounded-2xl p-8"
        >
          <div className="flex justify-between items-center mb-2">
            <span className="text-[#7a5c45]">{t("subtotal")}</span>
            <span className="text-[#1c0f08]">₪{totalPrice}</span>
          </div>
          {step !== "review" && shippingChoice && (
            <div className="flex justify-between items-center mb-2">
              <span className="text-[#7a5c45]">{t("shipping")}</span>
              <span className="text-[#1c0f08]">
                {shippingChoice.method === "pickup"
                  ? t("pickupSummary", { city: shippingChoice.pickupCity })
                  : t("homeSummary", { cost: shippingChoice.cost })}
              </span>
            </div>
          )}
          <div className="h-px bg-gradient-to-r from-transparent via-[#c4521a]/20 to-transparent my-6" />
          <div className="flex justify-between items-center mb-8">
            <span className="text-[#1c0f08] font-bold text-lg">{t("total")}</span>
            <span className="shimmer font-[family-name:var(--font-playfair)] font-bold text-3xl">
              ₪{grandTotal}
            </span>
          </div>

          {step === "review" && (
            <button
              onClick={() => setStep("info")}
              className="w-full py-5 rounded-full text-sm tracking-widest uppercase font-bold btn-gold"
            >
              {t("checkout")}
            </button>
          )}

          {step === "info" && (
            <div className="space-y-4">
              <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#1c0f08] mb-4">
                {t("yourInfo")}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("firstName")}
                  value={info.firstName}
                  onChange={(v) => setInfo({ ...info, firstName: v })}
                  error={infoErrors.firstName}
                  required
                />
                <Field
                  label={t("lastName")}
                  value={info.lastName}
                  onChange={(v) => setInfo({ ...info, lastName: v })}
                  error={infoErrors.lastName}
                  required
                />
              </div>
              <Field
                label={t("emailLabel")}
                type="email"
                value={info.email}
                onChange={(v) => setInfo({ ...info, email: v })}
                error={infoErrors.email}
                required
              />
              <Field
                label={t("phone")}
                type="tel"
                value={info.phone}
                onChange={(v) => setInfo({ ...info, phone: v })}
                error={infoErrors.phone}
                required
              />
              <Field
                label={t("address")}
                value={info.address}
                onChange={(v) => setInfo({ ...info, address: v })}
                error={infoErrors.address}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("city")}
                  value={info.city}
                  onChange={(v) => setInfo({ ...info, city: v })}
                  error={infoErrors.city}
                  required
                />
                <CountrySelect
                  locale={locale}
                  value={info.countryCode}
                  onChange={(code) =>
                    setInfo({
                      ...info,
                      countryCode: code,
                      zip: code === "IL" ? "" : info.zip,
                    })
                  }
                />
              </div>
              {!isIsrael && (
                <Field
                  label={t("zip")}
                  value={info.zip}
                  onChange={(v) => setInfo({ ...info, zip: v })}
                  error={infoErrors.zip}
                  required
                />
              )}

              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setStep("review")}
                  className="px-6 py-3 rounded-full text-xs tracking-widest uppercase font-bold border border-[rgba(196,82,26,0.3)] text-[#c4521a] hover:bg-[#c4521a]/5 transition"
                >
                  {t("back")}
                </button>
                <button
                  onClick={() => setStep("shipping")}
                  disabled={!infoValid}
                  className="flex-1 py-3 rounded-full text-xs tracking-widest uppercase font-bold btn-gold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t("nextShipping")}
                </button>
              </div>
            </div>
          )}

          {step === "shipping" && (
            <div className="space-y-4">
              <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#1c0f08] mb-4">
                {t("shippingMode")}
              </h2>

              {isIsrael && (
                <div
                  className={`p-5 rounded-2xl border transition ${
                    shippingMethod === "pickup"
                      ? "border-[#c4521a] bg-[#c4521a]/5"
                      : "border-[rgba(196,82,26,0.2)] hover:border-[#c4521a]/50"
                  }`}
                >
                  <div
                    className="flex justify-between items-start cursor-pointer"
                    onClick={() => setShippingMethod("pickup")}
                  >
                    <p className="font-bold text-[#1c0f08]">{t("pickup")}</p>
                    <span className="text-[#c4521a] font-bold">{t("free")}</span>
                  </div>
                  <select
                    value={pickupCity}
                    onChange={(e) => {
                      setPickupCity(e.target.value as PickupCity);
                      setShippingMethod("pickup");
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 w-full px-4 py-2 rounded-xl border border-[rgba(196,82,26,0.2)] bg-white text-[#1c0f08] focus:outline-none focus:border-[#c4521a]"
                  >
                    <option value="">{t("selectCity")}</option>
                    <option value="Jerusalem">Jerusalem</option>
                    <option value="Ashdod">Ashdod</option>
                    <option value="Netanya">Netanya</option>
                  </select>
                </div>
              )}

              <div
                className={`p-5 rounded-2xl border cursor-pointer transition ${
                  shippingMethod === "home"
                    ? "border-[#c4521a] bg-[#c4521a]/5"
                    : "border-[rgba(196,82,26,0.2)] hover:border-[#c4521a]/50"
                }`}
                onClick={() => setShippingMethod("home")}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-bold text-[#1c0f08]">{t("homeDelivery")}</p>
                    <p className="text-[#7a5c45] text-sm">
                      {isIsrael ? t("inIsrael") : t("outsideIsrael")}
                    </p>
                  </div>
                  <span className="text-[#c4521a] font-bold">
                    ₪{isIsrael ? 35 : 75}
                  </span>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setStep("info")}
                  className="px-6 py-3 rounded-full text-xs tracking-widest uppercase font-bold border border-[rgba(196,82,26,0.3)] text-[#c4521a] hover:bg-[#c4521a]/5 transition"
                >
                  {t("back")}
                </button>
                <button
                  onClick={() => setStep("pay")}
                  disabled={!shippingValid}
                  className="flex-1 py-3 rounded-full text-xs tracking-widest uppercase font-bold btn-gold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t("payAmount", { amount: grandTotal })}
                </button>
              </div>
            </div>
          )}

          {step === "pay" && shippingChoice && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#1c0f08]">
                  {t("securePayment")}
                </h2>
                <button
                  onClick={() => setStep("shipping")}
                  className="text-xs text-[#c4521a] hover:underline"
                >
                  {t("edit")}
                </button>
              </div>
              <p className="text-[#9a7255] text-xs tracking-wide mb-4">
                {t("paymentMethods")}
              </p>
              <HypPayIframe total={grandTotal} customer={customer} shipping={shippingChoice} />
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  error,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
  required?: boolean;
}) {
  const [touched, setTouched] = useState(false);
  const showError = touched && !!error;
  return (
    <div>
      <label className="block text-xs uppercase tracking-widest text-[#7a5c45] mb-2">
        {label} {required && <span className="text-[#c4521a]">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
        className={`w-full px-4 py-3 rounded-xl border bg-white text-[#1c0f08] focus:outline-none ${
          showError
            ? "border-red-400 focus:border-red-500"
            : "border-[rgba(196,82,26,0.2)] focus:border-[#c4521a]"
        }`}
      />
      {showError && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}
