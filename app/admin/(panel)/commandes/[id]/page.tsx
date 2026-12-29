import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import AuditList from "@/components/admin/AuditList";
import { gives } from "@/components/admin/coupons/coupon";
import HandOver from "@/components/admin/HandOver";
import CancelOrder from "@/components/admin/CancelOrder";
import { formatAmount, formatInstant, formatMoney } from "@/components/admin/format";
import { countryName, LOCALE_NAMES, METHOD_NAMES, ORDER_STATUS, PAID_WITH } from "@/components/admin/labels";
import { CancelledBadge, DeliveryBadge, OrderBadge, RefundBadge } from "@/components/admin/order-badges";
import PaidTwice, { PaidTwiceSettled } from "@/components/admin/PaidTwice";
import RecordPayment from "@/components/admin/RecordPayment";
import RefundOrder from "@/components/admin/RefundOrder";
import RetryButton from "@/components/admin/RetryButton";
import { getAdminService, requireAdmin } from "@/lib/admin";
import { getPublicCatalog } from "@/lib/catalog";

export const metadata: Metadata = { title: "Commande" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const service = await getAdminService();
  const { id } = await params;
  const order = await service.getOrder(decodeURIComponent(id));
  if (!order) notFound();
  const { customer } = order;
  const history = await service.listAudit(`order:${order.id}`);
  const city = order.pickupCity
    ? ((await getPublicCatalog()).pickupPoints.find((p) => p.id === order.pickupCity)?.name.fr ?? order.pickupCity)
    : null;
  /** Paid twice, and one payment still to give back. */
  const unsettled = order.secondPayment?.outcome === null;
  /** What the buyer paid, in another currency or in shekels. The shekel value stays in `order`. */
  const { foreign } = order;
  const paid = foreign ?? order;
  const { coupon, invoiceDocument: document } = order;
  /** In the same money as the lines around it. */
  const discount = foreign ? (foreign.discount ?? 0) : (coupon?.discount ?? 0);
  const customs = (foreign ? foreign.customs : order.customs) ?? 0;
  const currency = foreign?.currency ?? "ILS";
  const format = (amount: number) => formatAmount(amount, currency);
  const unitPrice = (item: (typeof order.items)[number]) => foreign?.unitPrices[item.productId] ?? item.unitPrice;
  // The same words as `Info` in lib/hyp.ts, which Hyp shows on the transaction.
  const description = `${order.items.map((i) => `${i.name} x${i.quantity}`).join(", ")} | ${
    order.method === "pickup" ? `Retrait ${order.pickupCity}` : `Livraison ${order.shippingCost}₪`
  }`;

  return (
    <>
      <Link href="/admin/commandes" className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
        ← Toutes les commandes
      </Link>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Commande {order.id}</h1>
      <p className="mt-1 text-muted">
        {formatInstant(order.createdAt)} · <OrderBadge status={order.status} /> <CancelledBadge cancelledAt={order.cancelledAt} />{" "}
        <RefundBadge refund={order.refund} />
      </p>

      {order.secondPayment &&
        (unsettled && order.paidWith && order.paidWith !== "free" && order.transactionId ? (
          <PaidTwice
            orderId={order.id}
            payments={[
              { with: order.paidWith, transactionId: order.transactionId, charged: { currency, total: paid.total } },
              order.secondPayment,
            ]}
            typed={order.typedTransactionId}
          />
        ) : (
          <PaidTwiceSettled second={order.secondPayment} />
        ))}

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <section aria-labelledby="items" className="panel p-4 sm:p-6">
            <h2 id="items" className="font-semibold">Contenu</h2>
            <ul className="mt-3 divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.productId} className="flex justify-between gap-4 py-3">
                  <span>
                    {item.name}
                    <span className="block text-sm text-muted">{item.quantity} × {format(unitPrice(item))}</span>
                  </span>
                  <span className="tabular-nums">{format(unitPrice(item) * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-line pt-3">
              <Line label="Sous-total">{format(paid.subtotal)}</Line>
              {discount > 0 && coupon && <Line label={`Coupon ${coupon.code} (${gives(coupon)})`}>−{format(discount)}</Line>}
              <Line label={order.method === "pickup" ? "Retrait" : "Prix de l’envoi"}>
                {order.method === "pickup" ? "Gratuit" : coupon?.type === "free_shipping" ? `Offerte par le coupon ${coupon.code}` : format(paid.shippingCost - customs)}
              </Line>
              {customs > 0 && <Line label="Frais de douane">{format(customs)}</Line>}
              <div className="flex justify-between gap-4 font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{format(paid.total)}</dd>
              </div>
            </dl>
            {coupon && coupon.shippingWaived > 0 && (
              <p className="mt-3 text-sm text-muted">Sans ce coupon, la livraison aurait coûté {formatMoney(coupon.shippingWaived)}.</p>
            )}
            {order.paidWith === "free" && (
              <p className="mt-3 text-sm text-muted">Commande gratuite grâce au coupon : aucun paiement, donc rien à rembourser et pas de facture.</p>
            )}
            {foreign && (
              <p className="mt-3 text-sm text-muted">
                Valeur en shekels : {formatMoney(order.total)}. Taux de la Banque d’Israël :{" "}
                {foreign.rate.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} ₪ pour {formatAmount(1, foreign.currency)}, le {formatInstant(foreign.rateDate)}.
              </p>
            )}
          </section>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <section aria-labelledby="customer" className="panel p-4 sm:p-6">
              <h2 id="customer" className="font-semibold">Client</h2>
              {customer ? (
                <dl className="mt-3 space-y-3 break-words">
                  <Detail label="Nom">{customer.firstName} {customer.lastName}</Detail>
                  <Detail label="E-mail">
                    <a href={`mailto:${customer.email}`} className="underline underline-offset-4">{customer.email}</a>
                  </Detail>
                  <Detail label="Téléphone">
                    <a href={`tel:${customer.phone.replace(/[^+\d]/g, "")}`} className="underline underline-offset-4">{customer.phone}</a>
                  </Detail>
                  {customer.address && (
                    <Detail label="Adresse">
                      {customer.address}
                      <br />
                      {customer.zip} {customer.city}, {countryName(customer.country)}
                    </Detail>
                  )}
                </dl>
              ) : (
                <p className="mt-3 text-muted">Coordonnées supprimées : commande non payée depuis plus de 30 jours.</p>
              )}
              <dl className="mt-3 space-y-3">
                <Detail label="Livraison">
                  {METHOD_NAMES[order.method]}{city && ` : ${city}`}
                </Detail>
                <Detail label="Langue">{LOCALE_NAMES[order.locale]}</Detail>
              </dl>
            </section>
            <section aria-labelledby="payment" className="panel p-4 sm:p-6">
              <h2 id="payment" className="font-semibold">Paiement</h2>
              <dl className="mt-3 space-y-3 break-words">
                <Detail label="État">{ORDER_STATUS[order.status]}{order.paidAt && `, le ${formatInstant(order.paidAt)}`}</Detail>
                {order.paidWith && <Detail label="Moyen">{PAID_WITH[order.paidWith]}</Detail>}
                <Detail label="Montant">{format(paid.total)}</Detail>
                {order.transactionId && <Detail label="Numéro de transaction">{order.transactionId}</Detail>}
              </dl>
            </section>
          </div>
        </div>

        <div className="space-y-4">
          {order.status === "paid" && (order.handedAt || (!order.cancelledAt && order.refund === "none")) && (
            <HandOver
              order={{ id: order.id, method: order.method, handedAt: order.handedAt, tracking: order.tracking, notice: order.notice }}
              closed={order.cancelledAt !== null || order.refund !== "none"}
              email={customer?.email ?? null}
            />
          )}
          <section aria-labelledby="sent" className="panel p-4 sm:p-6">
            <h2 id="sent" className="font-semibold">Envois au client</h2>
            <div className="mt-3 space-y-4">
              {(["invoice", "email"] as const).map((what) => (
                <div key={what}>
                  <p className="mb-2 flex justify-between gap-4">
                    <span>
                      {what === "invoice" ? "Facture (kabbalat mas)" : "E-mail de confirmation"}
                      {what === "invoice" && document && (
                        <span className="block text-sm text-muted">
                          {document.by === "hyp" ? "Par Hyp" : "Par Yeshinvoice"}{document.number && `, n° ${document.number}`}
                        </span>
                      )}
                    </span>
                    <DeliveryBadge what={what} status={order[what]} />
                  </p>
                  {what === "invoice" && document?.canOpen && (
                    <a href={`/api/admin/orders/${encodeURIComponent(order.id)}/invoice`} target="_blank" rel="noopener noreferrer" className="btn btn-quiet mb-2">
                      Ouvrir la facture
                    </a>
                  )}
                  {!order.cancelledAt && order.refund === "none" && (
                    <RetryButton orderId={order.id} what={what} status={order[what]} byHyp={what === "invoice" && document?.by === "hyp"} />
                  )}
                </div>
              ))}
            </div>
          </section>
          {order.status === "paid" && order.paidWith !== "free" && (!unsettled || order.refund !== "none") && (
            <RefundOrder
              order={{
                id: order.id,
                createdAt: order.createdAt,
                total: order.total,
                foreign: order.foreign,
                customerName: order.customerName,
                paidWith: order.paidWith,
                transactionId: order.transactionId,
                invoice: order.invoice,
                refund: order.refund,
                refundedAt: order.refundedAt,
                refundHow: order.refundHow,
                refundTransactionId: order.refundTransactionId,
                invoiceByHyp: document?.by === "hyp",
              }}
            />
          )}
          {order.status === "paid" && order.refund !== "refunded" && (
            <CancelOrder
              orderId={order.id}
              cancelled={order.cancelledAt !== null}
              refund={order.paidWith === "free" ? null : unsettled ? "suivez l’alerte en haut de la page" : "utilisez « Rembourser »"}
            />
          )}
          {(order.status !== "paid" || (order.paidWith === "paypal" && (!order.secondPayment || order.secondPayment.outcome === "wrong_number"))) && (
            <RecordPayment
              paidWithPayPal={order.status === "paid"}
              order={{ id: order.id, createdAt: order.createdAt, total: order.total, customerName: order.customerName }}
              description={description}
            />
          )}
        </div>
      </div>
      {history.length > 0 && <AuditList entries={history} />}
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-muted">
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0 tabular-nums">{children}</dd>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
