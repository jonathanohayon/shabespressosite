import type { Metadata } from "next";
import Link from "next/link";
import { formatAmount, formatInstant, formatMoney } from "@/components/admin/format";
import { countryName, METHOD_NAMES } from "@/components/admin/labels";
import { CancelledBadge, DeliveryBadge, HandoverBadge, OrderBadge, RefundBadge } from "@/components/admin/order-badges";
import { getAdminService, requireAdmin } from "@/lib/admin";
import type { OrderQuery } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Commandes" };

const FILTERS: { key: string; label: string; query: OrderQuery }[] = [
  { key: "", label: "Toutes", query: {} },
  { key: "a-preparer", label: "À préparer", query: { toPrepare: true } },
  { key: "a-traiter", label: "À traiter", query: { needsAttention: true } },
  { key: "payees", label: "Payées", query: { status: "paid" } },
  { key: "non-confirmees", label: "Non confirmées", query: { status: "created" } },
  { key: "refusees", label: "Refusées", query: { status: "failed" } },
  { key: "remboursees", label: "Remboursées", query: { refunded: true } },
];

type Props = { searchParams: Promise<{ filtre?: string | string[]; apres?: string | string[] }> };

const COLUMNS = "xl:grid xl:grid-cols-[9.5rem_minmax(0,1.3fr)_7.5rem_minmax(0,1fr)_6rem_6rem_5.5rem] xl:items-center xl:gap-4";

export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const service = await getAdminService();
  const { filtre, apres } = await searchParams;
  const filter = FILTERS.find((f) => f.key === filtre) ?? FILTERS[0];
  const cursor = typeof apres === "string" ? apres : undefined;
  const { orders, nextCursor } = await service.listOrders({ ...filter.query, cursor });
  const href = (key: string, after?: string) => {
    const query = new URLSearchParams({ ...(key && { filtre: key }), ...(after && { apres: after }) }).toString();
    return `/admin/commandes${query && `?${query}`}`;
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Commandes</h1>
      <nav aria-label="Filtrer les commandes" className="mt-5 flex flex-wrap gap-2">
        {FILTERS.map(({ key, label }) => (
          <Link
            key={key}
            href={href(key)}
            aria-current={key === filter.key ? "true" : undefined}
            className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 text-sm text-muted hover:text-ink aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:font-semibold aria-[current]:text-paper"
          >
            {label}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-sm text-muted">
        « Non confirmée » : le paiement n’est pas revenu jusqu’au site. L’acheteur est peut-être parti, ou a payé puis fermé la page.
      </p>

      {orders.length === 0 ? (
        <p className="panel mt-4 px-6 py-14 text-center text-muted">
          {filter.key || cursor ? "Aucune commande ici." : "Aucune commande pour l’instant. Elles apparaîtront ici dès la première."}
        </p>
      ) : (
        <div className="panel mt-4">
          <div aria-hidden="true" className={`hidden border-b border-line px-5 py-3 text-sm text-muted ${COLUMNS}`}>
            <span>Date</span>
            <span>Client</span>
            <span>Paiement</span>
            <span>Livraison</span>
            <span>Facture</span>
            <span>E-mail</span>
            <span className="text-right">Montant</span>
          </div>
          <ul className="divide-y divide-line">
            {orders.map((order) => (
              <li key={order.id} className={`relative px-4 py-4 text-sm hover:bg-paper xl:px-5 ${COLUMNS}`}>
                <span className="block text-muted">{formatInstant(order.createdAt)}</span>
                <span className="mt-1 block min-w-0 xl:mt-0">
                  {/* The link covers the whole row. */}
                  <Link href={`/admin/commandes/${encodeURIComponent(order.id)}`} className="font-semibold after:absolute after:inset-0">
                    {order.customerName ?? "Coordonnées supprimées"}
                  </Link>
                  <span className="block text-muted">{order.id}</span>
                </span>
                <span className="mt-2 flex flex-wrap gap-x-3 xl:mt-0">
                  <OrderBadge status={order.status} />
                  <CancelledBadge cancelledAt={order.cancelledAt} />
                  <RefundBadge refund={order.refund} />
                </span>
                <span className="block xl:inline">
                  {METHOD_NAMES[order.method]}
                  {order.country !== "IL" && `, ${countryName(order.country)}`}
                  <span className="block"><HandoverBadge order={order} /></span>
                </span>
                {(["invoice", "email"] as const).map((what) => (
                  <span key={what} className={order[what] === "not_due" ? "hidden xl:inline" : "mr-4 xl:mr-0"}>
                    <span className="text-muted xl:sr-only">{what === "invoice" ? "Facture : " : "E-mail : "}</span>
                    <DeliveryBadge what={what} status={order[what]} />
                  </span>
                ))}
                <span className="absolute top-4 right-4 font-semibold tabular-nums xl:static xl:text-right">
                  {order.foreign ? formatAmount(order.foreign.total, order.foreign.currency) : formatMoney(order.total)}
                  {order.foreign && <span className="block text-right font-normal text-muted">{formatMoney(order.total)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(cursor || nextCursor) && (
        <nav aria-label="Pages" className="mt-4 flex justify-between gap-3">
          {cursor ? <Link href={href(filter.key)} className="btn btn-quiet">Plus récentes</Link> : <span />}
          {nextCursor && <Link href={href(filter.key, nextCursor)} className="btn btn-quiet">Plus anciennes</Link>}
        </nav>
      )}
    </>
  );
}
