"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SaveResult } from "@/lib/admin/types";
import { couponErrors } from "@/lib/coupons/rules";
import type { Coupon, CouponInput, CouponSaveError } from "@/lib/coupons/types";
import { adminRequest, saveFailure } from "../api";
import Switch from "../Switch";
import { hasOnce, problem, scopes, summary, TYPES, warnings, type FieldName, type Machine } from "./coupon";

type Props = {
  /** null = a new coupon: its type is chosen first. */
  saved: Coupon | null;
  machines: Machine[];
  today: string;
};

const toNumber = (text: string) => (text.trim() === "" ? NaN : Number(text));
const RADIO = "h-5 w-5 shrink-0 accent-copper";

export default function CouponForm({ saved, machines, today }: Props) {
  const router = useRouter();
  const [type, setType] = useState<CouponInput["type"] | null>(saved?.type ?? null);
  const [code, setCode] = useState(saved?.code ?? "");
  const [name, setName] = useState(saved?.name ?? "");
  const [value, setValue] = useState(saved?.value ? String(saved.value) : "");
  const [freeQuantity, setFreeQuantity] = useState(saved?.freeQuantity ? String(saved.freeQuantity) : "1");
  const [chosen, setTo] = useState<"all" | "product" | "subtotal">(saved?.productId ? "product" : saved?.minimumSubtotal ? "subtotal" : "all");
  const [productId, setProductId] = useState(saved?.productId ?? "");
  const [min, setMin] = useState(saved?.minimumSubtotal ? String(saved.minimumSubtotal) : "");
  const [once, setOnce] = useState(saved?.oncePerOrder ?? false);
  const [startsOn, setStartsOn] = useState(saved?.startsOn ?? today);
  const [noEnd, setNoEnd] = useState(saved ? saved.endsOn === null : false);
  const [endsOn, setEndsOn] = useState(saved?.endsOn ?? "");
  const [limited, setLimited] = useState(saved ? saved.maxUses !== null : true);
  const [maxUses, setMaxUses] = useState(saved?.maxUses ? String(saved.maxUses) : "");
  const [oncePerCustomer, setOncePerCustomer] = useState(saved?.oncePerCustomer ?? false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  /** What the server refused, until the next change. */
  const [refused, setRefused] = useState<CouponSaveError[]>([]);
  const [failure, setFailure] = useState<string | null>(null);

  const allowed = scopes(type ?? "amount");
  const to = allowed.includes(chosen) ? chosen : allowed[0];
  const draft: CouponInput | null = type && {
    code: code.trim(),
    name: name.trim(),
    type,
    value: type === "free_shipping" ? 0 : toNumber(value),
    freeQuantity: type === "buy_get" ? toNumber(freeQuantity) : null,
    productId: to === "product" ? productId : null,
    minimumSubtotal: to === "subtotal" ? toNumber(min) : null,
    oncePerOrder: once && to !== "subtotal" && type !== "free_shipping" && type !== "buy_get",
    startsOn,
    endsOn: noEnd ? null : endsOn,
    maxUses: limited ? toNumber(maxUses) : null,
    oncePerCustomer,
  };
  const errors = draft ? couponErrors(draft, machines.map((m) => m.id)) : [];
  // The code and the name are not in the summary.
  const readable = draft && errors.every((e) => e === "invalid_code" || e === "invalid_name");
  const cautions = readable ? warnings(draft, machines) : [];
  const wrong = draft ? [...(tried ? errors : []), ...refused].map((e) => problem(e, draft)) : [];
  const error = (field: FieldName) => wrong.find((p) => p.field === field)?.text;
  const alone = wrong.filter((p) => p.field === null).map((p) => p.text);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft || busy) return;
    const form = e.currentTarget;
    const focus = (first: CouponSaveError) => form.querySelector<HTMLElement>(`[name="${problem(first, draft).field}"]`)?.focus();
    setTried(true);
    if (errors.length > 0) return focus(errors[0]);
    setBusy(true);
    const { status, data } = saved
      ? await adminRequest<SaveResult<Coupon, CouponSaveError>>(`coupons/${encodeURIComponent(saved.id)}`, "PUT", draft)
      : await adminRequest<SaveResult<Coupon, CouponSaveError>>("coupons", "POST", draft);
    if (data && "ok" in data && data.ok) {
      // A new coupon: its link shows at once.
      router.push(saved ? "/admin/coupons" : `/admin/coupons?partager=${encodeURIComponent(data.value.id)}`);
      router.refresh();
      return; // still busy: a second click would make a second coupon
    }
    setBusy(false);
    if (data && "ok" in data) {
      setRefused(data.errors);
      focus(data.errors[0]);
    } else {
      setFailure(saveFailure(status));
    }
  }

  return (
    <form noValidate onSubmit={submit} onChange={() => { setRefused([]); setFailure(null); }} className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4">
        <Group title="Ce que le coupon donne">
          <div className="grid gap-3 sm:grid-cols-3">
            {TYPES.map((k) => (
              <label key={k.type} className="flex cursor-pointer gap-3 rounded-lg border border-line p-4 has-[:checked]:border-copper has-[:checked]:bg-paper">
                <input type="radio" name="type" checked={type === k.type} onChange={() => { setType(k.type); setValue(""); }} className={RADIO} />
                <span>
                  <span className="block font-semibold">{k.title}</span>
                  <span className="mt-1 block text-sm text-muted">{k.detail}</span>
                </span>
              </label>
            ))}
          </div>
          {type === "buy_get" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Text name="value" label="Machines achetées" value={value} onChange={setValue} error={error("value")} numeric />
              <Text name="freeQuantity" label="Machines offertes" value={freeQuantity} onChange={setFreeQuantity} error={error("freeQuantity")} hint="Les moins chères de la commande." numeric />
            </div>
          )}
          {type && type !== "free_shipping" && type !== "buy_get" && (
            <Text name="value" label={type === "percent" ? "Réduction (%)" : type === "fixed_price" ? "Prix avec le code (₪)" : "Réduction (₪)"} value={value} onChange={setValue} error={error("value")} numeric className="sm:max-w-56" />
          )}
        </Group>

        {type && (
          <>
            <Group title="Le code">
              <div className="grid gap-4 sm:grid-cols-2">
                <Text name="code" label="Code tapé par l’acheteur" value={code} onChange={(v) => setCode(v.toUpperCase())} error={error("code")} hint="Majuscules ou minuscules, l’acheteur peut taper les deux." />
                <Text name="name" label="Nom interne" value={name} onChange={setName} error={error("name")} hint="Vous seul le voyez." />
              </div>
            </Group>

            <Group title="S’applique à">
              {allowed.length > 1 && <fieldset className="space-y-1">
                <legend className="sr-only">S’applique à</legend>
                {([["all", "Tous les produits"], ["product", "Une seule machine"], ["subtotal", "Les commandes à partir d’un montant"]] as const)
                  .filter(([key]) => allowed.includes(key))
                  .map(([key, label]) => (
                  <Option key={key} name="to" label={label} checked={to === key} onSelect={() => setTo(key)} />
                ))}
              </fieldset>}
              {to === "product" && (
                <label className="block sm:max-w-80">
                  <span className="text-sm">Machine</span>
                  <select name="product" value={productId} aria-invalid={Boolean(error("product"))} onChange={(e) => setProductId(e.target.value)} className="field mt-1">
                    <option value="">Choisir…</option>
                    {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                  {error("product") && <span className="mt-1 block text-sm text-danger">{error("product")}</span>}
                </label>
              )}
              {to === "subtotal" && (
                <Text name="min" label="Sous-total minimum (₪)" value={min} onChange={setMin} error={error("min")} hint="Prix des machines, sans la livraison." numeric className="sm:max-w-56" />
              )}
              {hasOnce(draft!) && (
                <fieldset className="border-t border-line pt-4">
                  <legend className="float-left mb-1 w-full text-sm text-muted">Si la commande a plusieurs machines</legend>
                  <div className="clear-both space-y-1">
                    <Option name="once" label="Sur chaque machine concernée" checked={!once} onSelect={() => setOnce(false)} />
                    <Option name="once" label="Une fois par commande, sur la machine la moins chère" checked={once} onSelect={() => setOnce(true)} />
                  </div>
                </fieldset>
              )}
            </Group>

            <Group title="Dates et limites">
              <div className="grid gap-4 sm:grid-cols-2">
                <Text name="startsOn" type="date" label="Premier jour" value={startsOn} onChange={setStartsOn} error={error("startsOn")} />
                {!noEnd && <Text name="endsOn" type="date" label="Dernier jour (inclus)" value={endsOn} onChange={setEndsOn} error={error("endsOn")} />}
              </div>
              <Switch label="Pas de date de fin" checked={noEnd} onChange={setNoEnd} />
              <div className="border-t border-line pt-3">
                <Switch label="Limiter le nombre total d’utilisations" checked={limited} onChange={setLimited} />
                {limited && <Text name="maxUses" label="Utilisations en tout" value={maxUses} onChange={setMaxUses} error={error("maxUses")} numeric className="mt-2 sm:max-w-56" />}
              </div>
              <div>
                <Switch label="Une seule utilisation par client" checked={oncePerCustomer} onChange={setOncePerCustomer} />
                {oncePerCustomer && <p className="ml-8 text-sm text-muted">Vérifié au moment de payer, avec l’e-mail de l’acheteur.</p>}
              </div>
            </Group>
          </>
        )}
      </div>

      {type && (
        <aside className="panel p-5 lg:sticky lg:top-6">
          <h2 className="font-semibold">En clair</h2>
          <p aria-live="polite" className={`mt-2 ${readable ? "" : "text-muted"}`}>
            {readable ? summary(draft, machines, today) : "Complétez le formulaire pour lire le résultat."}
          </p>
          {cautions.map((text) => (
            <p key={text} role="note" className="mt-3 border-l-2 border-danger pl-3 text-sm">
              <strong className="font-semibold text-danger">Attention. </strong>{text}
            </p>
          ))}
          <div aria-live="polite">
            {wrong.length > alone.length && (
              <p className="mt-4 text-sm text-danger">{wrong.length - alone.length === 1 ? "Un champ est à corriger." : `${wrong.length - alone.length} champs sont à corriger.`}</p>
            )}
            {[...alone, ...(failure ? [failure] : [])].map((text) => <p key={text} className="mt-4 text-sm text-danger">{text}</p>)}
          </div>
          <button className="btn btn-main mt-5 w-full" disabled={busy}>{busy ? "En cours…" : saved ? "Enregistrer" : "Créer le coupon"}</button>
          <Link href="/admin/coupons" className="btn btn-quiet mt-3 w-full">Annuler</Link>
        </aside>
      )}
    </form>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel space-y-4 p-4 sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Option({ name, label, checked, onSelect }: { name: string; label: string; checked: boolean; onSelect: () => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className={RADIO} />
      <span>{label}</span>
    </label>
  );
}

function Text({ name, label, value, onChange, error, hint, numeric = false, type = "text", className = "" }: {
  name: FieldName;
  label: string;
  value: string;
  onChange: (text: string) => void;
  error?: string;
  hint?: string;
  numeric?: boolean;
  type?: "text" | "date";
  className?: string;
}) {
  const note = error ?? hint;
  return (
    <div className={className}>
      <label className="block">
        <span className="text-sm">{label}</span>
        <input
          name={name}
          type={type}
          inputMode={numeric ? "numeric" : undefined}
          autoComplete="off"
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={note && `coupon-${name}`}
          onChange={(e) => onChange(e.target.value)}
          className="field mt-1 aria-[invalid=true]:border-danger"
        />
      </label>
      {note && <p id={`coupon-${name}`} className={`mt-1 text-sm ${error ? "text-danger" : "text-muted"}`}>{note}</p>}
    </div>
  );
}
