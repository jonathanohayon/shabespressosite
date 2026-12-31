"use client";

import { ACCESSORY_DELIVERY_COST } from "@/config/shipping";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AdminProduct, ProductSaveError, SaveResult } from "@/lib/admin/types";
import { MAX_PRICE, overrideErrors } from "@/lib/catalog/pricing";
import type { ProductOverride } from "@/lib/catalog/types";
import { products } from "@/lib/products";
import { adminRequest, saveFailure } from "./api";
import ConfirmDialog from "./ConfirmDialog";
import { formatDay, formatMoney } from "./format";
import { priceTimeline, type PricePeriod } from "./price-timeline";
import Switch from "./Switch";

const ERRORS: Record<ProductSaveError, string> = {
  invalid_price: `Le prix doit être un nombre entier de 1 à ${MAX_PRICE}.`,
  invalid_sale_price: `Le prix promo doit être un nombre entier de 1 à ${MAX_PRICE}.`,
  sale_not_below_price: "Le prix promo doit être plus bas que le prix.",
  invalid_sale_dates: "La fin de la promo doit être le même jour que le début, ou après.",
  invalid_delivery_abroad: `La livraison à l’étranger doit être un nombre entier de 0 à ${MAX_PRICE}, ou vide.`,
  unknown_product: "Cette machine n’existe plus sur le site.",
};

/** "" is not 0: an empty field is an invalid price. */
const toNumber = (text: string) => (text.trim() === "" ? NaN : Number(text));

export default function ProductForm({
  product,
  today,
  generalFee,
}: {
  product: AdminProduct;
  today: string;
  /** Delivery abroad in the settings, for a machine without its own fee. */
  generalFee: number;
}) {
  const router = useRouter();
  const { id, name, basePrice } = product;
  const saved = product.override;
  const [price, setPrice] = useState(String(saved.price ?? basePrice));
  const [onSale, setOnSale] = useState(saved.sale !== null);
  const [salePrice, setSalePrice] = useState(saved.sale ? String(saved.sale.price) : "");
  const [startsOn, setStartsOn] = useState(saved.sale?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(saved.sale?.endsOn ?? "");
  const [available, setAvailable] = useState(saved.available);
  const [inDollars, setInDollars] = useState(saved.deliveryAbroadUsd !== null);
  const savedFee = saved.deliveryAbroadUsd ?? saved.deliveryAbroad;
  const [abroad, setAbroad] = useState(savedFee === null ? "" : String(savedFee));
  const [customs, setCustoms] = useState(saved.customs);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const base = products.find((p) => p.id === id);
  if (!base) return null;

  const amount = toNumber(price);
  const fee = abroad.trim() === "" ? null : toNumber(abroad);
  const next: ProductOverride = {
    // An untouched price keeps following the one in the code.
    price: saved.price === null && amount === basePrice ? null : amount,
    sale: onSale ? { price: toNumber(salePrice), startsOn: startsOn || null, endsOn: endsOn || null } : null,
    available,
    // With a fee in dollars, the one in shekels sleeps.
    deliveryAbroad: fee !== null && inDollars ? saved.deliveryAbroad : fee,
    deliveryAbroadUsd: inDollars ? fee : null,
    customs,
  };
  const problems = overrideErrors(base, next);
  // JSON writes NaN as null: a field that is not a number would pass for an empty one.
  const changed = problems.length > 0 || JSON.stringify(next) !== JSON.stringify(saved);
  const abroadText = base.accessory
    ? `${formatMoney(ACCESSORY_DELIVERY_COST)} par commande, comme en Israël. Sans retrait. Avec une machine : rien de plus.`
    : fee === null
      ? `${formatMoney(generalFee)} par commande (frais général)`
      : fee === 0
        ? "gratuite"
        : `${inDollars ? `${fee} $` : formatMoney(fee)} par machine`;
  const customsText = customs ? "ajoutés, selon le pays" : "aucun";

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setErrors([]);
    setDone(false);
  };

  async function save() {
    setBusy(true);
    const { status, data } = await adminRequest<SaveResult<AdminProduct, ProductSaveError>>(`products/${id}`, "PUT", next);
    setBusy(false);
    setConfirming(false);
    if (data && "ok" in data) {
      if (data.ok) {
        setDone(true);
        router.refresh();
      } else {
        setErrors(data.errors.map((e) => ERRORS[e]));
      }
    } else {
      setErrors([saveFailure(status)]);
    }
  }

  return (
    <form
      noValidate
      aria-label={name}
      className="panel p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        setErrors(problems.map((p) => ERRORS[p]));
        if (problems.length === 0) setConfirming(true);
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg font-semibold">{name}</h2>
        <p className="text-sm text-muted">
          Affiché maintenant :{" "}
          <Shown price={product.current.price} struck={product.current.originalPrice > product.current.price ? product.current.originalPrice : null} />
          {!product.current.available && ", bientôt de retour"}
        </p>
      </div>

      <div className="mt-5 grid gap-x-8 gap-y-5 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <label className="block sm:max-w-56">
            <span className="text-sm">Prix (₪)</span>
            <input name="price" inputMode="numeric" value={price} onChange={(e) => edit(setPrice)(e.target.value)} className="field mt-1" />
          </label>
          <Switch label="En promotion" checked={onSale} onChange={edit(setOnSale)} />
          {onSale && (
            <div className="grid gap-4 border-l-2 border-line pl-4 sm:grid-cols-3">
              <label>
                <span className="text-sm">Prix promo (₪)</span>
                <input name="salePrice" inputMode="numeric" value={salePrice} onChange={(e) => edit(setSalePrice)(e.target.value)} className="field mt-1" />
              </label>
              <label>
                <span className="text-sm">Premier jour (facultatif)</span>
                <input name="startsOn" type="date" value={startsOn} onChange={(e) => edit(setStartsOn)(e.target.value)} className="field mt-1" />
              </label>
              <label>
                <span className="text-sm">Dernier jour (facultatif)</span>
                <input name="endsOn" type="date" value={endsOn} onChange={(e) => edit(setEndsOn)(e.target.value)} className="field mt-1" />
              </label>
            </div>
          )}
          {!base.accessory && <div>
            <div className="flex items-end gap-2">
            <label className="block w-full sm:max-w-56">
              <span className="text-sm">Livraison à l’étranger</span>
              <input
                name="deliveryAbroad"
                inputMode="numeric"
                value={abroad}
                placeholder={inDollars ? undefined : String(generalFee)}
                aria-describedby={`${id}-abroad`}
                onChange={(e) => edit(setAbroad)(e.target.value)}
                className="field mt-1"
              />
            </label>
              <select
                aria-label="Monnaie de la livraison à l’étranger"
                value={inDollars ? "USD" : "ILS"}
                onChange={(e) => edit(setInDollars)(e.target.value === "USD")}
                className="field w-20"
              >
                <option value="ILS">₪</option>
                <option value="USD">$</option>
              </select>
            </div>
            <p id={`${id}-abroad`} className="mt-1 text-sm text-muted">
              Vide : frais général des réglages, une fois par commande. Rempli : compté pour chaque {name}, et les
              machines sans frais propre n’ajoutent rien. 0 : gratuite. En dollars : converti au
              taux du jour.
            </p>
          </div>}
          {!base.accessory && <Switch label="Frais de douane à l’étranger" checked={customs} onChange={edit(setCustoms)} />}
          <Switch label="Disponible à la vente" checked={available} onChange={edit(setAvailable)} />
        </div>

        <div className="rounded-lg bg-sand p-4 text-sm">
          <h3 className="font-semibold">{changed ? "Après enregistrement" : "Sur la boutique"}</h3>
          {problems.length > 0 ? (
            <p className="mt-2 text-muted">Complétez les montants pour voir le résultat.</p>
          ) : (
            <>
              <Timeline periods={priceTimeline(base, next, today)} available={available} />
              <p className="mt-3">Livraison à l’étranger : {abroadText}</p>
              <p className="mt-1">Frais de douane : {customsText}</p>
            </>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {errors.length > 0 && (
          <ul className="mt-5 space-y-1 text-danger">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {done && !changed && <p className="mt-5 text-[#006c10]">Enregistré. La boutique est à jour.</p>}
      </div>
      <button className="btn btn-main mt-5 w-full disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted sm:w-auto" disabled={!changed}>
        Vérifier et enregistrer
      </button>

      {confirming && (
        <ConfirmDialog title={`Changer ${name} ?`} confirmLabel="Enregistrer" busy={busy} onConfirm={save} onCancel={() => setConfirming(false)}>
          <p className="text-muted">La boutique affichera :</p>
          <Timeline periods={priceTimeline(base, next, today)} available={available} />
          <p className="mt-3">Livraison à l’étranger : {abroadText}</p>
          <p className="mt-1">Frais de douane : {customsText}</p>
        </ConfirmDialog>
      )}
    </form>
  );
}

function Shown({ price, struck }: { price: number; struck: number | null }) {
  return (
    <>
      <strong className="font-semibold text-ink">{formatMoney(price)}</strong>
      {struck !== null && (
        <>
          {" "}
          <span className="sr-only">au lieu de </span>
          <s>{formatMoney(struck)}</s>
        </>
      )}
    </>
  );
}

function Timeline({ periods, available }: { periods: PricePeriod[]; available: boolean }) {
  return (
    <>
      <ul className="mt-2 space-y-2">
        {periods.map(({ from, price, struck }, i) => (
          <li key={from}>
            <span className="block text-muted">{i === 0 ? "Dès maintenant" : `À partir du ${formatDay(from)}`}</span>
            <Shown price={price} struck={struck} />
          </li>
        ))}
      </ul>
      {!available && <p className="mt-3">Marquée « bientôt de retour », impossible à commander.</p>}
    </>
  );
}
