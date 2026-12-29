"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FOLLOW_UP_DAYS } from "@/config/follow-ups";
import type { SaveResult, SettingsSaveError, ShopSettings } from "@/lib/admin/types";
import { NO_PICKUP_DETAILS } from "@/lib/catalog/base";
import type { PickupPoint } from "@/lib/catalog/types";
import { hasPartialText } from "@/lib/pickup";
import { adminRequest, saveFailure } from "./api";
import CustomsFields, { type CustomsRow } from "./CustomsFields";
import PickupFields from "./PickupFields";
import Switch from "./Switch";

const LANGUAGES = [
  { code: "fr", label: "Français" },
  { code: "en", label: "Anglais" },
  { code: "he", label: "Hébreu" },
] as const;

const ERRORS: Record<SettingsSaveError, string> = {
  invalid_delivery_fee: "Les frais de livraison doivent être des nombres entiers, 0 ou plus.",
  invalid_customs: "Frais de douane : chaque pays a besoin de deux pourcentages de 0 à 100, avec deux décimales au plus.",
  invalid_pickup_point: "Points de retrait : le nom est obligatoire dans les trois langues et différent pour chaque point proposé, le téléphone est un numéro (chiffres, espaces, +, -, points et parenthèses).",
  invalid_order_copy_email: "L’adresse e-mail pour la copie des commandes n’est pas valide.",
  invalid_banner: "Un bandeau affiché a besoin de son texte dans les trois langues.",
};

const toNumber = (text: string) => (text.trim() === "" ? NaN : Number(text));

const percent = (value: number) => String(value).replace(".", ",");
const toPercent = (text: string) => toNumber(text.replace(",", "."));

/** The id is what orders store, so it is set once, when the point is added. */
function newId(name: string, taken: Set<string>): string {
  const slug = name.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "city";
  let id = slug;
  for (let n = 2; taken.has(id); n++) id = `${slug}-${n}`;
  return id;
}

/** Buyers choose by name, and the page after payment finds the point by its name. */
function sameName(cities: PickupPoint[]): string | undefined {
  const offered = cities.filter((c) => c.active);
  for (const { code } of LANGUAGES) {
    const names = offered.map((c) => c.name[code].trim().toLowerCase());
    const twin = offered.find((_, i) => names[i] && names.indexOf(names[i]) !== i);
    if (twin) return twin.name[code].trim();
  }
}

type City = PickupPoint & { key: string; added?: boolean };

export default function SettingsForm({ settings }: { settings: ShopSettings }) {
  const router = useRouter();
  const [israel, setIsrael] = useState(String(settings.delivery.israel));
  const [international, setInternational] = useState(String(settings.delivery.international));
  const [customs, setCustoms] = useState<CustomsRow[]>(
    settings.customs.map(({ country, duty, vat }) => ({ country, duty: percent(duty), vat: percent(vat) })),
  );
  const [cities, setCities] = useState<City[]>(settings.pickupPoints.map((p) => ({ ...p, key: p.id })));
  const [email, setEmail] = useState(settings.orderCopyEmail ?? "");
  const [banner, setBanner] = useState(settings.banner);
  const [tipsEmail, setTipsEmail] = useState(settings.tipsEmail);
  const [reviewEmail, setReviewEmail] = useState(settings.reviewEmail);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const editCity = (key: string, change: Partial<City>) =>
    setCities((list) => list.map((c) => (c.key === key ? { ...c, ...change } : c)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const taken = new Set(cities.filter((c) => !c.added).map((c) => c.id));
    const pickupPoints = cities.map(({ added, ...city }) => {
      const finalId = added ? newId(city.name.en, taken) : city.id;
      taken.add(finalId);
      return { ...city, id: finalId };
    });
    const next: ShopSettings = {
      delivery: { israel: toNumber(israel), international: toNumber(international) },
      customs: customs.map(({ country, duty, vat }) => ({ country, duty: toPercent(duty), vat: toPercent(vat) })),
      pickupPoints,
      orderCopyEmail: email.trim() || null,
      banner,
      tipsEmail,
      reviewEmail,
    };
    setErrors([]);
    setDone(false);
    const partial = cities.filter(hasPartialText).map((c) => c.name.fr || "Nouveau point");
    if (partial.length > 0) {
      setErrors([`${partial.join(", ")} : adresse, horaires et consignes se remplissent dans les trois langues, ou restent vides.`]);
      return;
    }
    const twin = sameName(cities);
    if (twin) {
      setErrors([`Deux points proposés s’appellent « ${twin} » : le client ne pourrait pas les distinguer. Précisez le nom, par exemple « ${twin} (centre) ».`]);
      return;
    }
    setBusy(true);
    const { status, data } = await adminRequest<SaveResult<ShopSettings, SettingsSaveError>>("settings", "PUT", next);
    setBusy(false);
    if (!data || !("ok" in data)) return setErrors([saveFailure(status)]);
    if (!data.ok) return setErrors(data.errors.map((code) => ERRORS[code]));
    setCities(data.value.pickupPoints.map((p) => ({ ...p, key: p.id })));
    setDone(true);
    router.refresh();
  }

  return (
    <form noValidate onSubmit={save} onChange={() => setDone(false)} className="mt-6 space-y-4">
      <fieldset className="panel p-4 sm:p-6">
        <legend className="float-left w-full text-lg font-semibold">Frais de livraison</legend>
        <div className="clear-both grid gap-4 pt-4 sm:max-w-md sm:grid-cols-2">
          <label>
            <span className="text-sm">En Israël (₪)</span>
            <input name="israel" inputMode="numeric" value={israel} onChange={(e) => setIsrael(e.target.value)} className="field mt-1" />
          </label>
          <label>
            <span className="text-sm">À l’étranger (₪)</span>
            <input name="international" inputMode="numeric" value={international} onChange={(e) => setInternational(e.target.value)} className="field mt-1" />
          </label>
        </div>
      </fieldset>

      <CustomsFields
        rows={customs}
        onChange={(rows) => {
          setCustoms(rows);
          setDone(false);
        }}
      />

      <fieldset className="panel p-4 sm:p-6">
        <legend className="float-left w-full text-lg font-semibold">Points de retrait</legend>
        <ul className="clear-both divide-y divide-line pt-2">
          {cities.map((city) => (
            <li key={city.key} className={`py-4 ${city.active ? "" : "my-2 rounded-lg bg-ink/5 px-3 text-muted"}`}>
              <h3 className="mb-3 flex items-baseline justify-between gap-4 font-semibold">
                {city.name.fr || "Nouveau point"}
                {!city.active && <span className="text-sm font-normal">Non proposé</span>}
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                {LANGUAGES.map(({ code, label }) => (
                  <label key={code}>
                    <span className="text-sm">Nom, {label.toLowerCase()}</span>
                    <input
                      value={city.name[code]}
                      dir={code === "he" ? "rtl" : undefined}
                      lang={code}
                      onChange={(e) => editCity(city.key, { name: { ...city.name, [code]: e.target.value } })}
                      className="field mt-1"
                    />
                  </label>
                ))}
              </div>
              <PickupFields city={city} languages={LANGUAGES} startOpen={city.added} onChange={(change) => editCity(city.key, change)} />
              <div className="mt-2 flex items-center justify-between gap-4">
                <Switch label="Proposé au client" checked={city.active} onChange={(active) => editCity(city.key, { active })} />
                {city.added && (
                  <button
                    type="button"
                    className="min-h-11 text-sm text-muted underline underline-offset-4 hover:text-ink"
                    onClick={() => setCities((list) => list.filter((c) => c.key !== city.key))}
                  >
                    Retirer
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn btn-quiet mt-2"
          onClick={() =>
            setCities((list) => [
              ...list,
              { key: crypto.randomUUID(), id: "", name: { fr: "", en: "", he: "" }, active: true, ...NO_PICKUP_DETAILS, added: true },
            ])
          }
        >
          Ajouter un point de retrait
        </button>
      </fieldset>

      <fieldset className="panel p-4 sm:p-6">
        <legend className="float-left w-full text-lg font-semibold">Copie des commandes</legend>
        <label className="clear-both block pt-4 sm:max-w-md">
          <span className="text-sm">Adresse e-mail (vide : aucune copie)</span>
          <input name="orderCopyEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1" />
        </label>
      </fieldset>

      <fieldset className="panel p-4 sm:p-6">
        <legend className="float-left w-full text-lg font-semibold">E-mails après l’achat</legend>
        <div className="clear-both pt-2">
          <Switch
            label={`E-mail de conseils, ${FOLLOW_UP_DAYS.tips} jours après le paiement`}
            checked={tipsEmail}
            onChange={setTipsEmail}
          />
          <Switch
            label={`E-mail de demande d’avis, ${FOLLOW_UP_DAYS.review} jours après le paiement`}
            checked={reviewEmail}
            onChange={setReviewEmail}
          />
          <p className="mt-2 text-sm text-muted">
            Seules les commandes payées après l’activation sont concernées. Les réponses des clients arrivent à l’adresse de
            copie des commandes.
          </p>
          {(tipsEmail || reviewEmail) && !email.trim() && (
            <p role="status" className="mt-2 text-sm text-danger">
              Sans adresse de copie des commandes, aucun de ces e-mails ne part.
            </p>
          )}
        </div>
      </fieldset>

      <fieldset className="panel p-4 sm:p-6">
        <legend className="float-left w-full text-lg font-semibold">Bandeau en haut du site</legend>
        <div className="clear-both pt-2">
          <Switch label="Afficher le bandeau" checked={banner.enabled} onChange={(enabled) => setBanner({ ...banner, enabled })} />
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            {LANGUAGES.map(({ code, label }) => (
              <label key={code}>
                <span className="text-sm">{label}</span>
                <textarea
                  rows={3}
                  value={banner.text[code]}
                  dir={code === "he" ? "rtl" : undefined}
                  lang={code}
                  onChange={(e) => setBanner({ ...banner, text: { ...banner.text, [code]: e.target.value } })}
                  className="field mt-1"
                />
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <div aria-live="polite">
        {errors.length > 0 && (
          <ul className="space-y-1 text-danger">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {done && <p className="text-[#006c10]">Enregistré. La boutique est à jour.</p>}
      </div>
      <button className="btn btn-main w-full sm:w-auto" disabled={busy}>
        {busy ? "Enregistrement…" : "Enregistrer les réglages"}
      </button>
    </form>
  );
}
