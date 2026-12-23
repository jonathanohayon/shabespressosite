import type { AuditEntry, ShopSettings } from "@/lib/admin/types";
import type { Sale } from "@/lib/catalog/types";
import { products } from "@/lib/products";
import { formatDay, formatInstant, formatMoney } from "./format";

const FIELDS: Record<string, string> = {
  price: "Prix",
  sale: "Promotion",
  available: "Disponible",
  delivery: "Frais de livraison",
  deliveryAbroad: "Livraison à l’étranger",
  pickupPoints: "Points de retrait",
  orderCopyEmail: "Copie des commandes",
  banner: "Bandeau",
  tipsEmail: "E-mail de conseils",
  reviewEmail: "E-mail de demande d’avis",
  cancelled: "Annulée",
  paid: "Paiement enregistré à la main",
  refunded: "Remboursée",
  paidTwice: "Payée deux fois",
  givenBack: "Paiement remboursé à la main",
  wrongNumber: "Faux numéro retiré",
  extraPayment: "Paiement en trop, à rembourser",
};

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

export default function AuditList({ entries }: { entries: AuditEntry[] }) {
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
                <strong className="font-semibold">
                  {products.find((p) => `product:${p.id}` === entry.subject)?.name ??
                    (entry.subject.startsWith("order:") ? `Commande ${entry.subject.slice(6)}` : "Réglages")}
                </strong>
                , {(FIELDS[entry.field] ?? entry.field).toLowerCase()} : {describe(entry, entry.oldValue)}{" "}
                <span aria-label="devient">→</span> {describe(entry, entry.newValue)}
                {entry.field === "refunded" && entry.oldValue === "unknown" && " (noté à la main)"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
