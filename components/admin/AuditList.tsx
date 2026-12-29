import type { AuditEntry, ShopSettings } from "@/lib/admin/types";
import type { Sale } from "@/lib/catalog/types";
import type { CouponInput } from "@/lib/coupons/types";
import { findCountry } from "@/lib/countries";
import { products } from "@/lib/products";
import { gives, appliesTo, TYPES } from "./coupons/coupon";
import { formatDay, formatInstant, formatMoney } from "./format";

const FIELDS: Record<string, string> = {
  price: "Prix",
  sale: "Promotion",
  available: "Disponible",
  delivery: "Frais de livraison",
  deliveryAbroad: "Livraison à l’étranger",
  deliveryAbroadUsd: "Livraison à l’étranger, en dollars",
  customs: "Frais de douane",
  pickupPoints: "Points de retrait",
  orderCopyEmail: "Copie des commandes",
  banner: "Bandeau",
  tipsEmail: "E-mail de conseils",
  reviewEmail: "E-mail de demande d’avis",
  cancelled: "Annulée",
  handed: "Expédiée ou prête",
  paid: "Paiement enregistré à la main",
  refunded: "Remboursée",
  paidTwice: "Payée deux fois",
  givenBack: "Paiement remboursé à la main",
  wrongNumber: "Faux numéro retiré",
  extraPayment: "Paiement en trop, à rembourser",
};

const COUPON_FIELDS: Record<string, string> = {
  code: "Code",
  name: "Nom interne",
  type: "Ce qu’il donne",
  value: "Réduction",
  freeQuantity: "Machines offertes",
  productId: "Machine",
  minimumSubtotal: "Sous-total minimum",
  oncePerOrder: "Une fois par commande",
  startsOn: "Premier jour",
  endsOn: "Dernier jour",
  maxUses: "Utilisations en tout",
  oncePerCustomer: "Une seule par client",
  active: "Actif",
};

function describeCoupon(field: string, value: unknown): string {
  switch (field) {
    case "type": return TYPES.find((t) => t.type === value)?.title ?? String(value);
    case "productId": return value === null ? "toutes" : (products.find((p) => p.id === value)?.name ?? String(value));
    case "minimumSubtotal": return typeof value === "number" ? formatMoney(value) : "aucun";
    case "startsOn":
    case "endsOn": return typeof value === "string" ? formatDay(value) : "aucun";
    case "freeQuantity": return value === null ? "aucune" : String(value);
    case "maxUses": return value === null ? "illimitées" : String(value);
    case "oncePerOrder":
    case "oncePerCustomer":
    case "active": return value ? "oui" : "non";
    default: return String(value);
  }
}

/** Codes by coupon id. A deleted coupon is no longer in the list: its last entry has its code. */
function couponCodes(entries: AuditEntry[], coupons: { id: string; code: string }[]) {
  const codes = new Map(coupons.map(({ id, code }) => [`coupon:${id}`, code]));
  for (const { subject, field, oldValue } of entries) {
    if (field === "deleted" && typeof oldValue === "string") codes.set(subject, oldValue);
  }
  return codes;
}

function describe(entry: AuditEntry, value: unknown): string {
  switch (entry.field) {
    case "price": {
      const base = products.find((p) => `product:${p.id}` === entry.subject)?.price;
      return typeof value === "number" ? formatMoney(value) : base ? formatMoney(base) : "prix d’origine";
    }
    case "sale": {
      const sale = value as Sale | null;
      if (!sale) return "aucune";
      const from = sale.startsOn ? ` du ${formatDay(sale.startsOn)}` : "";
      const to = sale.endsOn ? ` jusqu’au ${formatDay(sale.endsOn)}` : "";
      return `${formatMoney(sale.price)}${from}${to}`;
    }
    case "available":
    case "cancelled":
    case "handed":
    case "paid":
      return value ? "oui" : "non";
    case "paidTwice":
      return value === "paypal" ? "oui, la deuxième fois avec PayPal" : value ? "oui, la deuxième fois par carte" : "non";
    case "givenBack":
    case "wrongNumber":
    case "extraPayment":
      return typeof value === "string" ? value : "aucun";
    case "refunded":
      return value === "unknown" ? "à vérifier" : value ? "oui" : "non";
    case "delivery": {
      const fees = value as ShopSettings["delivery"];
      return `Israël ${formatMoney(fees.israel)}, étranger ${formatMoney(fees.international)}`;
    }
    case "deliveryAbroad":
      if (value === 0) return "gratuite";
      return typeof value === "number" ? `${formatMoney(value)} par machine` : "frais général";
    case "deliveryAbroadUsd":
      return typeof value === "number" ? `${value} $ par machine` : "aucune";
    case "customs": {
      if (typeof value === "boolean") return value ? "oui" : "non";
      // Only the countries that changed: the table is long.
      const rate = (table: unknown, code: string) => (table as ShopSettings["customs"]).find(({ country }) => country === code);
      const [before, after] = [entry.oldValue, entry.newValue] as ShopSettings["customs"][];
      const changed = [...new Set([...before, ...after].map(({ country }) => country))].filter(
        (code) => JSON.stringify(rate(before, code)) !== JSON.stringify(rate(after, code)),
      );
      return changed
        .map((code) => {
          const now = rate(value, code);
          const percent = (n: number) => `${String(n).replace(".", ",")} %`;
          return `${findCountry(code)?.name ?? code} ${now ? `${percent(now.duty)} et TVA ${percent(now.vat)}` : "aucun"}`;
        })
        .join(", ");
    }
    case "pickupPoints":
      return (value as ShopSettings["pickupPoints"]).filter((p) => p.active).map((p) => p.name.fr).join(", ") || "aucune";
    case "orderCopyEmail":
      return typeof value === "string" ? value : "aucune";
    case "banner": {
      const banner = value as ShopSettings["banner"];
      return banner.enabled ? `« ${banner.text.fr} »` : "masqué";
    }
    case "tipsEmail":
    case "reviewEmail":
      return value ? "activé" : "désactivé";
    default:
      return "modifié";
  }
}

type Props = { entries: AuditEntry[]; coupons?: { id: string; code: string }[] };

export default function AuditList({ entries, coupons = [] }: Props) {
  const codes = couponCodes(entries, coupons);
  return (
    <section aria-labelledby="audit-title" className="mt-10">
      <h2 id="audit-title" className="text-lg font-semibold">Derniers changements</h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-muted">Aucun changement pour l’instant.</p>
      ) : (
        <ul className="panel mt-3 divide-y divide-line">
          {entries.map((entry) => (
            <li key={`${entry.at} ${entry.subject} ${entry.field}`} className="grid gap-x-6 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[11rem_1fr] sm:px-5">
              <span className="text-muted">{formatInstant(entry.at)}</span>
              <span>
                {entry.subject.startsWith("coupon:") ? (
                  <CouponChange entry={entry} code={codes.get(entry.subject) ?? "Coupon supprimé"} />
                ) : (
                  <>
                    <strong className="font-semibold">
                      {products.find((p) => `product:${p.id}` === entry.subject)?.name ??
                        (entry.subject.startsWith("order:") ? `Commande ${entry.subject.slice(6)}` : "Réglages")}
                    </strong>
                    , {(FIELDS[entry.field] ?? entry.field).toLowerCase()} : {describe(entry, entry.oldValue)}{" "}
                    <span aria-label="devient">→</span> {describe(entry, entry.newValue)}
                    {entry.field === "refunded" && entry.oldValue === "unknown" && " (noté à la main)"}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CouponChange({ entry: { field, oldValue, newValue }, code }: { entry: AuditEntry; code: string }) {
  const created = field === "created" ? (newValue as CouponInput) : null;
  return (
    <>
      <strong className="font-semibold">{code}</strong>
      {created ? (
        `, créé : ${gives(created)} ${appliesTo(created, products)}`
      ) : field === "deleted" ? (
        ", supprimé"
      ) : (
        <>
          , {(COUPON_FIELDS[field] ?? field).toLowerCase()} : {describeCoupon(field, oldValue)} <span aria-label="devient">→</span>{" "}
          {describeCoupon(field, newValue)}
        </>
      )}
    </>
  );
}
