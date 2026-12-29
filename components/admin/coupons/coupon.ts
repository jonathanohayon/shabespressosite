/** What a coupon is, says and warns about on the admin screens. Pure. */

import { MAX_PRICE } from "@/lib/catalog/pricing";
import type { Locale } from "@/config/locales";
import { canCostNothing } from "@/lib/coupons/discount";
import { MAX_MACHINES } from "@/lib/coupons/rules";
import type { Coupon, CouponInput, CouponSaveError } from "@/lib/coupons/types";
import { formatDay, formatMoney } from "../format";

export type CouponStatus = "active" | "scheduled" | "expired" | "used_up" | "inactive";
/** With today's price, sale included. */
export type Machine = { id: string; name: string; price: number };

export type SharedMachine = Machine & { slug: string; available: boolean };

export const TYPES: { type: CouponInput["type"]; title: string; detail: string }[] = [
  { type: "amount", title: "Montant", detail: "Par exemple 100 ₪ de moins" },
  { type: "percent", title: "Pourcentage", detail: "Par exemple 10 % de moins" },
  { type: "fixed_price", title: "Prix promo", detail: "Une machine à un prix fixe, par exemple 199 ₪" },
  { type: "buy_get", title: "Machines offertes", detail: "Par exemple 2 achetées, 1 offerte" },
  { type: "free_shipping", title: "Livraison offerte", detail: "L’acheteur ne paie que les machines" },
];

/** What each kind can be limited to, the first by default. */
export const scopes = (type: CouponInput["type"]): ("all" | "product" | "subtotal")[] =>
  type === "fixed_price" ? ["product"] : type === "buy_get" ? ["all", "product"] : type === "free_shipping" ? ["all", "subtotal"] : ["all", "product", "subtotal"];

/** Whether the question "each machine or only one" makes sense. */
export const hasOnce = ({ type, minimumSubtotal }: Pick<CouponInput, "type" | "minimumSubtotal">) =>
  type !== "free_shipping" && type !== "buy_get" && minimumSubtotal === null;

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

export function couponStatus(c: Coupon, today: string): CouponStatus {
  if (!c.active) return "inactive";
  if (c.maxUses !== null && c.uses >= c.maxUses) return "used_up";
  if (c.endsOn !== null && c.endsOn < today) return "expired";
  return c.startsOn > today ? "scheduled" : "active";
}

export function gives({ type, value, freeQuantity }: Pick<CouponInput, "type" | "value"> & { freeQuantity?: number | null }): string {
  if (type === "buy_get") return `${plural(value, "achetée")}, ${plural(freeQuantity ?? 0, "offerte")}`;
  if (type === "fixed_price") return `Prix de ${formatMoney(value)}`;
  if (type === "free_shipping") return "Livraison offerte";
  return type === "percent" ? `${value}\u00a0%` : formatMoney(value);
}

export function appliesTo({ productId, minimumSubtotal }: Pick<CouponInput, "productId" | "minimumSubtotal">, machines: Pick<Machine, "id" | "name">[]): string {
  if (minimumSubtotal !== null) return `dès ${formatMoney(minimumSubtotal)} de machines`;
  if (productId !== null) return `sur ${machines.find((m) => m.id === productId)?.name ?? "une machine retirée"}`;
  return "sur tous les produits";
}

export function summary(c: CouponInput, machines: Pick<Machine, "id" | "name">[], today: string): string {
  const parts = [`${gives(c)} ${appliesTo(c, machines)}`];
  if (c.type === "buy_get") parts.push(`une fois par commande, ${c.freeQuantity === 1 ? "la moins chère est offerte" : "les moins chères sont offertes"}`);
  if (hasOnce(c)) parts.push(c.oncePerOrder ? "une fois par commande, sur la machine la moins chère" : "sur chaque machine concernée");
  if (c.startsOn > today) parts.push(`à partir du ${formatDay(c.startsOn)}`);
  parts.push(c.endsOn ? `jusqu’au ${formatDay(c.endsOn)} inclus` : "sans date de fin");
  parts.push(c.maxUses === null ? "utilisations illimitées" : `${c.maxUses} utilisation${c.maxUses > 1 ? "s" : ""}`);
  if (c.oncePerCustomer) parts.push("une seule par client");
  return `${parts.join(", ")}.`;
}

/** They never prevent saving. */
export function warnings(c: CouponInput, machines: Machine[]): string[] {
  const found: string[] = [];
  const machine = machines.find((m) => m.id === c.productId);
  if (c.type === "fixed_price" && machine && machine.price <= c.value) {
    found.push(`${machine.name} coûte déjà ${formatMoney(machine.price)} : à ce prix, le code ne donne rien.`);
  }
  if (c.maxUses !== null) return found;
  if (canCostNothing(c, machines)) {
    found.push(
      c.minimumSubtotal === null
        ? "Avec ce code, une machine peut coûter 0 ₪, et le nombre d’utilisations n’est pas limité."
        : "Avec ce code, toutes les machines d’une commande peuvent coûter 0 ₪, et le nombre d’utilisations n’est pas limité.",
    );
  }
  if (c.endsOn === null) found.push("Ni date de fin, ni limite d’utilisations : ce code marchera tant que vous ne le désactivez pas.");
  return found;
}

/** Why a link would not give the discount, or null. */
export function shareNote(c: Coupon, machine: Machine, today: string): string | null {
  const status = couponStatus(c, today);
  if (status === "scheduled") return `Ce coupon commence le ${formatDay(c.startsOn)} : avant, le lien ne donne pas la réduction.`;
  if (status !== "active") return "Ce coupon n’est plus actif : le lien ne donne pas la réduction.";
  if (c.minimumSubtotal !== null && machine.price < c.minimumSubtotal) return `Une seule machine à ce prix ne suffit pas : le code demande ${formatMoney(c.minimumSubtotal)} de machines.`;
  if (c.type === "buy_get") return `Une seule machine ne suffit pas : la réduction compte à partir de ${c.value + (c.freeQuantity ?? 0)} machines dans le panier.`;
  if (c.type === "fixed_price" && machine.price <= c.value) return `${machine.name} coûte déjà ${formatMoney(machine.price)} : le code ne donne rien.`;
  return null;
}

/** The WhatsApp message, in the buyer's language. */
export function shareMessage({ type, value, freeQuantity, code }: Pick<Coupon, "type" | "value" | "freeQuantity" | "code">, machine: string, locale: Locale, link: string): string {
  const off = type === "percent" ? `${value}%` : `₪${value}`;
  const given = freeQuantity ?? 0;
  const words = {
    fr: {
      free_shipping: "livraison offerte", fixed_price: `${off} au lieu du prix habituel`,
      buy_get: `${plural(value, "achetée")}, ${plural(given, "offerte")}`, amount: `${off} de réduction`, percent: `${value}\u00a0% de réduction`,
    },
    en: { free_shipping: "free delivery", fixed_price: `only ${off}`, buy_get: `buy ${value}, get ${given} free`, amount: `${off} off`, percent: `${off} off` },
    he: { free_shipping: "משלוח חינם", fixed_price: `רק ${off}`, buy_get: `קונים ${value}, מקבלים ${given} במתנה`, amount: `${off} הנחה`, percent: `${off} הנחה` },
  }[locale][type];
  switch (locale) {
    case "fr": return `${machine} : ${words} avec le code ${code}. Il est déjà dans le lien :\n${link}`;
    case "en": return `${machine}: ${words} with code ${code}. It is already in the link:\n${link}`;
    case "he": return `${machine}: ${words} עם הקוד ${code}. הקוד כבר בתוך הקישור:\n${link}`;
  }
}

export type FieldName = "type" | "code" | "name" | "value" | "freeQuantity" | "product" | "min" | "startsOn" | "endsOn" | "maxUses";

/** Where each refusal shows, and in which words. */
export function problem(error: CouponSaveError, c: CouponInput): { field: FieldName | null; text: string } {
  switch (error) {
    case "invalid_code": return { field: "code", text: "Le code : de 3 à 20 lettres, chiffres, « - » ou « _ », sans espace." };
    case "code_taken": return { field: "code", text: "Un autre coupon a déjà ce code." };
    case "invalid_name": return { field: "name", text: "Donnez un nom à ce coupon, de 60 caractères au plus." };
    case "invalid_value":
      return {
        field: "value",
        text: c.type === "percent" ? "Le pourcentage : un nombre entier de 1 à 100."
          : c.type === "buy_get" ? `Les machines achetées : un nombre entier de 1 à ${MAX_MACHINES}.`
          : `${c.type === "fixed_price" ? "Le prix" : "Le montant"} : un nombre entier de 1 à ${MAX_PRICE}.`,
      };
    case "invalid_free_quantity": return { field: "freeQuantity", text: `Les machines offertes : un nombre entier de 1 à ${MAX_MACHINES}.` };
    case "unknown_product": return { field: "product", text: "Choisissez la machine." };
    case "invalid_minimum": return { field: "min", text: `Le sous-total minimum : un nombre entier de 1 à ${MAX_PRICE}.` };
    case "invalid_dates":
      return c.startsOn
        ? { field: "endsOn", text: "Le dernier jour doit être le même jour que le premier, ou après." }
        : { field: "startsOn", text: "Choisissez le premier jour." };
    case "invalid_max_uses": return { field: "maxUses", text: "Le nombre d’utilisations : un nombre entier à partir de 1." };
    case "unknown_coupon": return { field: null, text: "Ce coupon n’existe plus : il a été supprimé." };
    // The form cannot send these.
    case "invalid_type":
    case "product_with_minimum":
    case "once_with_minimum":
    case "buy_get_alone":
    case "shipping_for_order_only":
      return { field: null, text: "Ces choix ne vont pas ensemble. Rechargez la page." };
  }
}
