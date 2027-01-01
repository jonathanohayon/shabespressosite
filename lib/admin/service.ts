/** The admin's real data. */
import "server-only";

import { customsOf } from "@/lib/invoice-lines";
import { hypInvoiceLink } from "@/lib/hyp";
import { issuerOf } from "@/lib/invoice";
import { recordPayment, refund, resolveRefund } from "@/lib/orders/by-hand";
import { send } from "@/lib/orders/fulfil";
import { countAttempts, paidOrders } from "@/lib/orders/stats";
import { claimHandover, claimRetry, findOrder, listOrders, setCancelled, settleSecondPayment, undoHandover } from "@/lib/orders/store";
import { overrideOf } from "@/lib/catalog/base";
import { listHistory, loadShop, saveOverride, saveSettings } from "@/lib/catalog/store";
import { deleteCoupon, listCoupons, saveCoupon, setCouponActive } from "@/lib/coupons/store";
import { importMarketing, readMarketing, readPicture } from "@/lib/marketing/store";
import { foreignOf } from "@/lib/payment/order";
import { products } from "@/lib/products";
import { previousDays, resolveRange } from "./range";
import { toAdminProduct } from "./rules";
import { computeStats } from "./stats";
import type { AdminService, OrderDetail, OrderSummary } from "./types";

const PAGE_SIZE = 20;
const HISTORY_SIZE = 100;

type Found = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

const toSummary = (order: Found): OrderSummary => ({
  id: order.id,
  status: order.status,
  createdAt: order.createdAt.toISOString(),
  paidAt: order.paidAt?.toISOString() ?? null,
  cancelledAt: order.cancelledAt?.toISOString() ?? null,
  customerName: order.customer && `${order.customer.firstName} ${order.customer.lastName}`,
  total: order.total,
  foreign: foreignOf(order),
  method: order.shipping.method,
  country: order.country,
  locale: order.locale,
  invoice: order.invoice,
  email: order.email,
  handedAt: order.handedAt?.toISOString() ?? null,
  notice: order.notice,
  refund: order.refund,
  refundedAt: order.refundedAt?.toISOString() ?? null,
  refundHow: order.refundHow,
});

function invoiceDocument(order: Found): OrderDetail["invoiceDocument"] {
  if (order.status !== "paid" || order.paidWith === "free") return null;
  const by = issuerOf(order);
  return {
    by,
    number: by === "hyp" ? null : order.invoiceNumber,
    canOpen: by === "hyp" ? order.invoice === "sent" : order.invoiceUrl !== null,
  };
}

const toDetail = (order: Found): OrderDetail => ({
  ...toSummary(order),
  items: order.items.map(({ product, quantity }) => ({
    productId: product.id,
    name: product.name,
    unitPrice: product.price,
    quantity,
  })),
  subtotal: order.subtotal,
  shippingCost: order.shipping.cost,
  customs: customsOf(order.shipping),
  coupon: order.coupon
    ? {
        code: order.coupon.code,
        type: order.coupon.type,
        value: order.coupon.value,
        freeQuantity: order.coupon.freeQuantity ?? null,
        discount: order.coupon.discount,
        shippingWaived: order.coupon.shippingWaived,
      }
    : null,
  tracking: order.tracking,
  pickupCity: order.shipping.method === "pickup" ? order.shipping.pickupCity : null,
  customer: order.customer,
  paidWith: order.paidWith ?? null,
  transactionId: order.transactionId,
  secondPayment: order.secondPayment && {
    with: order.secondPayment.with,
    transactionId: order.secondPayment.id,
    outcome: order.secondPayment.outcome,
    charged:
      order.secondPayment.with === "paypal" && order.foreign
        ? { currency: order.foreign.currency, total: order.foreign.total }
        : { currency: "ILS", total: order.total },
  },
  typedTransactionId: order.typedTransactionId,
  refundTransactionId: order.refundTransactionId,
  invoiceDocument: invoiceDocument(order),
});

export const adminService: AdminService = {
  async listOrders({ status, needsAttention, refunded, toPrepare, cursor } = {}) {
    const found = await listOrders({ status, needsAttention, refunded, toPrepare, after: cursor, limit: PAGE_SIZE });
    const page = found.slice(0, PAGE_SIZE);
    return {
      orders: page.map(toSummary),
      nextCursor: found.length > PAGE_SIZE ? page[PAGE_SIZE - 1].id : null,
    };
  },
  async getOrder(id) {
    const order = await findOrder(id);
    return order && toDetail(order);
  },
  async invoiceLink(orderId) {
    const order = await findOrder(orderId);
    if (!order || !invoiceDocument(order)?.canOpen) return null;
    if (issuerOf(order) === "yeshinvoice") return order.invoiceUrl;
    return order.transactionId ? hypInvoiceLink(order.transactionId) : null;
  },
  async retry(orderId, { what, confirmedNotSent }) {
    const claim = await claimRetry(orderId, what, confirmedNotSent === true);
    return claim.ok ? { ok: true, status: await send(claim.order, what) } : claim;
  },
  async setCancelled(orderId, cancelled) {
    const result = await setCancelled(orderId, cancelled);
    return result.ok
      ? { ok: true, cancelledAt: result.cancelledAt?.toISOString() ?? null }
      : result;
  },
  async handOver(orderId, request) {
    if (!request.done) {
      const undone = await undoHandover(orderId);
      return undone.ok ? { ok: true, notice: "not_due" } : undone;
    }
    const claim = await claimHandover(orderId, request);
    if (!claim.ok) return claim;
    return { ok: true, notice: request.notify ? await send(claim.order, "notice") : "skipped" };
  },
  recordPayment,
  refund,
  resolveRefund,
  settleSecondPayment,
  listCoupons,
  saveCoupon,
  setCouponActive,
  deleteCoupon,
  async listProducts() {
    const shop = await loadShop();
    return products.map((base) => toAdminProduct(base, overrideOf(shop, base.id), new Date()));
  },
  async saveProduct(id, override) {
    const base = products.find((p) => p.id === id);
    if (!base) return { ok: false, errors: ["unknown_product"] };
    const errors = await saveOverride(base, override);
    if (errors.length) return { ok: false, errors };
    return { ok: true, value: toAdminProduct(base, override, new Date()) };
  },
  async getSettings() {
    return (await loadShop()).settings;
  },
  async saveSettings(settings) {
    const errors = await saveSettings(settings);
    return errors.length ? { ok: false, errors } : { ok: true, value: settings };
  },
  getMarketing: readMarketing,
  importMarketing,
  getPicture: readPicture,
  listAudit: (subject) => listHistory(HISTORY_SIZE, subject),
  async getStats(range) {
    const days = resolveRange(range);
    if (!days) return null;
    const before = previousDays(days);
    const [orders, attempts, attemptsBefore] = await Promise.all([
      paidOrders({ from: before.from, to: days.to }),
      countAttempts(days),
      countAttempts(before),
    ]);
    return {
      current: computeStats(orders, attempts, days),
      previous: computeStats(orders, attemptsBefore, before),
    };
  },
};
