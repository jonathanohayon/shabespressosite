/**
 * In-memory `AdminService` with made-up orders, for tests and local screens.
 * Never reached in production: see `getAdminService`.
 */

import {
  HOME_DELIVERY_COST_IL,
  HOME_DELIVERY_COST_INTL,
  PICKUP_CITIES,
} from "@/config/shipping";
import { LOCALES } from "@/config/locales";
import { addDays, shopDate } from "@/lib/catalog/dates";
import { baseShop } from "@/lib/catalog/base";
import { overrideErrors } from "@/lib/catalog/pricing";
import { seedOverride } from "@/lib/catalog/seed";
import type { ProductOverride } from "@/lib/catalog/types";
import { codeKey, couponErrors } from "@/lib/coupons/rules";
import type { Coupon, CouponInput } from "@/lib/coupons/types";
import { inForeign } from "@/lib/exchange-rate";
import { fakeMarketing, fakePicture } from "@/lib/marketing/fake";
import type { Picture } from "@/lib/marketing/types";
import { products } from "@/lib/products";
import { previousDays, resolveRange, type Days } from "./range";
import { changes, settingsErrors, toAdminProduct } from "./rules";
import { computeStats } from "./stats";
import type {
  AdminProduct,
  AdminService,
  AuditEntry,
  OrderDetail,
  OrderSummary,
  Stats,
} from "./types";

const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What a click on "refund" gives; any other paid order is undone at Hyp. */
const REFUND_ENDS: Record<string, "refused" | "refunded" | "unknown"> = {
  SBFAKE0013: "refused",
  SBFAKE0015: "refunded",
  SBFAKE0016: "unknown",
};

const BY_PAYPAL = new Set([20, 22, 25, 28, 31, 37, 40]);
const IN_DOLLARS = new Set([28, 31, 37]);
const IN_EUROS = new Set([40]);
const REFUNDED = new Set([11, 31]);

function sampleCoupon(i: number, subtotal: number, delivery: number): OrderDetail["coupon"] {
  if (i === 5) return { code: "FIRST10", type: "percent", value: 10, discount: Math.ceil(subtotal / 10), shippingWaived: 0 };
  if (i === 18) return { code: "TEST100", type: "percent", value: 100, discount: subtotal, shippingWaived: 0 };
  if (i === 23) return { code: "OLD_SHIP", type: "free_shipping", value: 0, discount: 0, shippingWaived: delivery };
  return null;
}

/** 4 unpaid, 6 cancelled, 9 unpaid and its buyer deleted, 11 refunded, 12 refund unknown, 17 nothing sent, 20 PayPal,
 * 22 paid by PayPal then by card, 25 PayPal and its refund unknown, 26 paid by card twice,
 * 5 with 10 % off, 18 made free by a coupon, 23 with free delivery, 28 paid in dollars, 31 in dollars and refunded, 37 in dollars then by card, 40 paid in euros. */
function sampleOrders(now: Date): OrderDetail[] {
  return Array.from({ length: 60 }, (_, i): OrderDetail => {
    const product = products[i % products.length];
    const quantity = i % 7 === 0 ? 2 : 1;
    const pickup = i % 3 === 0;
    const country = IN_DOLLARS.has(i) ? "US" : IN_EUROS.has(i) ? "FR" : pickup || i % 4 !== 0 ? "IL" : "FR";
    const shippingCost = pickup
      ? 0
      : country === "IL" ? HOME_DELIVERY_COST_IL : HOME_DELIVERY_COST_INTL;
    const subtotal = product.price * quantity;
    const coupon = sampleCoupon(i, subtotal, shippingCost);
    const total = subtotal - (coupon?.discount ?? 0) + shippingCost - (coupon?.shippingWaived ?? 0);
    const free = coupon !== null && total === 0;
    const status = i % 5 === 4 ? "created" : i % 11 === 10 ? "failed" : "paid";
    const createdAt = new Date(now.getTime() - i * 1.5 * DAY_MS).toISOString();
    const paid = status === "paid";
    return {
      id: `SBFAKE${String(i).padStart(4, "0")}`,
      status,
      createdAt,
      paidAt: paid ? createdAt : null,
      cancelledAt: i === 6 ? createdAt : null,
      refund: REFUNDED.has(i) ? "refunded" : i === 12 || i === 25 ? "unknown" : "none",
      refundedAt: REFUNDED.has(i) ? createdAt : null,
      refundHow: i === 11 ? "cancelled" : i === 31 ? "refunded" : null,
      paidWith: !paid ? null : free ? "free" : BY_PAYPAL.has(i) ? "paypal" : "hyp",
      transactionId: !paid || free ? null : BY_PAYPAL.has(i) ? `FAKEPAYPAL${i}` : String(400_000_000 + i),
      secondPayment: [22, 26, 37].includes(i)
        ? { with: "hyp", transactionId: `4000009${i}`, outcome: null, charged: { currency: "ILS", total: subtotal + shippingCost } }
        : null,
      typedTransactionId: i === 22 || i === 37 ? `4000009${i}` : i === 26 ? "400000026" : null,
      refundTransactionId: null,
      invoiceDocument: !paid || free ? null : BY_PAYPAL.has(i) ? { by: "yeshinvoice", number: `6${String(i).padStart(4, "0")}`, canOpen: true } : { by: "hyp", number: null, canOpen: i !== 1 && i !== 2 && i !== 17 },
      customerName: i === 9 ? null : `Test Buyer ${i + 1}`,
      total,
      foreign: IN_DOLLARS.has(i) || IN_EUROS.has(i)
        ? {
            currency: IN_EUROS.has(i) ? "EUR" : "USD",
            ...inForeign([{ id: product.id, price: product.price, quantity }], shippingCost, { tenThousandths: IN_EUROS.has(i) ? 35_651 : 33_330 }),
            rate: IN_EUROS.has(i) ? 3.5651 : 3.333,
            rateDate: createdAt,
          }
        : null,
      method: pickup ? "pickup" : "home",
      country,
      locale: LOCALES[i % LOCALES.length],
      invoice: !paid ? "not_due" : i === 1 ? "failed" : i === 2 ? "unknown" : i === 17 || free ? "skipped" : "sent",
      email: !paid ? "not_due" : i === 3 ? "failed" : i === 17 ? "skipped" : "sent",
      // The last twelve days are still to prepare; 13 has failed to tell its buyer.
      handedAt: paid && i > 8 ? createdAt : null,
      notice: !paid || i <= 8 ? "not_due" : i === 13 ? "failed" : "sent",
      tracking: paid && i > 8 && !pickup ? `RR${String(i).padStart(9, "0")}IL` : null,
      items: [{ productId: product.id, name: product.name, unitPrice: product.price, quantity }],
      subtotal,
      coupon,
      shippingCost: coupon?.shippingWaived ? 0 : shippingCost,
      customs: 0,
      pickupCity: pickup ? PICKUP_CITIES[i % PICKUP_CITIES.length] : null,
      customer: i === 9 ? null : {
        firstName: "Test",
        lastName: `Buyer ${i + 1}`,
        email: `buyer${i + 1}@example.test`,
        phone: "+972 50 000 0000",
        address: "1 Sample Street",
        city: "Sampletown",
        country,
      },
    };
  });
}

/** 1 for the first machine, 2 used more often than its limit, 3 over, 4 switched off and free. */
function sampleCoupons(today: string): Coupon[] {
  const base = {
    freeQuantity: null, productId: null, minimumSubtotal: null, oncePerOrder: false, startsOn: "2026-01-01", endsOn: null, maxUses: null,
    oncePerCustomer: false, active: true, uses: 0,
  };
  return [
    { ...base, id: "4", code: "TEST100", name: "Test, tout offert", type: "percent", value: 100, active: false },
    { ...base, id: "3", code: "OLD_SHIP", name: "Test, livraison", type: "free_shipping", value: 0, minimumSubtotal: 500, endsOn: addDays(today, -1), uses: 3 },
    { ...base, id: "2", code: "FIRST10", name: "Test, 10 premiers", type: "percent", value: 10, oncePerOrder: true, maxUses: 10, uses: 11, oncePerCustomer: true },
    { ...base, id: "1", code: "MINUS50", name: "Test, une machine", type: "amount", value: 50, productId: products[0].id, uses: 2 },
  ];
}

function toSummary(order: OrderDetail): OrderSummary {
  const {
    id, status, createdAt, paidAt, cancelledAt, refund, refundedAt, refundHow,
    customerName, total, foreign, method, country, locale, invoice, email, handedAt, notice,
  } = order;
  return {
    id, status, createdAt, paidAt, cancelledAt, refund, refundedAt, refundHow,
    customerName, total, foreign, method, country, locale, invoice, email, handedAt, notice,
  };
}

/** Every made-up order is an attempt of its own. */
function statsOf(all: OrderDetail[], days: Days): Stats {
  const dayOf = (at: string) => shopDate(new Date(at));
  const started = all.map((o) => ({ ...o, day: dayOf(o.createdAt) }))
    .filter(({ day }) => day >= days.from && day <= days.to);
  const count = (status: string) => started.filter((o) => o.status === status).length;
  return computeStats(
    all.flatMap((o) => (o.paidAt && !o.cancelledAt && o.refund !== "refunded" ? [{ ...o, day: dayOf(o.paidAt), items: o.items.map((line) => ({ ...line, discount: o.coupon?.discount })) }] : [])),
    { paid: count("paid"), failed: count("failed"), notConfirmed: count("created") },
    days,
  );
}

export function createFakeAdminService(clock: () => Date = () => new Date()): AdminService {
  const orders = sampleOrders(clock());
  const overrides = new Map<string, ProductOverride>();
  let coupons = sampleCoupons(shopDate(clock()));
  let lastCoupon = coupons.length;
  let marketing = fakeMarketing(clock());
  let loaded = new Map<string, Picture>();
  const audit: AuditEntry[] = [];
  let { settings } = baseShop("shop@example.test");

  function record<T extends object>(subject: string, before: T, after: T) {
    const at = clock().toISOString();
    for (const change of changes(before, after)) audit.unshift({ at, subject, ...change });
  }

  function adminProduct(id: string): AdminProduct | null {
    const base = products.find((p) => p.id === id);
    if (!base) return null;
    return toAdminProduct(base, structuredClone(overrides.get(id) ?? seedOverride(id)), clock());
  }

  return {
    async listProducts() {
      return products.map((p) => adminProduct(p.id)!);
    },
    async saveProduct(id, override) {
      const base = products.find((p) => p.id === id);
      if (!base) return { ok: false, errors: ["unknown_product"] };
      const errors = overrideErrors(base, override);
      if (errors.length) return { ok: false, errors };
      record(`product:${id}`, overrides.get(id) ?? seedOverride(id), override);
      overrides.set(id, structuredClone(override));
      return { ok: true, value: adminProduct(id)! };
    },
    async getSettings() {
      return structuredClone(settings);
    },
    async saveSettings(next) {
      const errors = settingsErrors(next, settings);
      if (errors.length) return { ok: false, errors };
      record("settings", settings, next);
      settings = structuredClone(next);
      return { ok: true, value: structuredClone(settings) };
    },
    async listCoupons() {
      return structuredClone(coupons);
    },
    async saveCoupon(id, input) {
      const before = coupons.find((c) => c.id === id);
      if (id !== null && !before) return { ok: false, errors: ["unknown_coupon"] };
      const errors = couponErrors(input, products.map((p) => p.id));
      if (coupons.some((c) => c.id !== id && codeKey(c.code) === codeKey(input.code))) errors.push("code_taken");
      if (errors.length) return { ok: false, errors };
      const saved: Coupon = { active: true, uses: 0, ...before, ...structuredClone(input), id: id ?? String(++lastCoupon) };
      if (before) record<CouponInput>(`coupon:${saved.id}`, before, input);
      else record<object>(`coupon:${saved.id}`, { created: null }, { created: structuredClone(input) });
      coupons = before ? coupons.map((c) => (c === before ? saved : c)) : [saved, ...coupons];
      return { ok: true, value: structuredClone(saved) };
    },
    async setCouponActive(id, active) {
      const coupon = coupons.find((c) => c.id === id);
      if (!coupon) return null;
      record(`coupon:${id}`, { active: coupon.active }, { active });
      coupon.active = active;
      return structuredClone(coupon);
    },
    async deleteCoupon(id) {
      const coupon = coupons.find((c) => c.id === id);
      if (!coupon) return false;
      record<object>(`coupon:${id}`, { deleted: coupon.code }, { deleted: true });
      coupons = coupons.filter((c) => c !== coupon);
      return true;
    },
    async listOrders({ status, needsAttention, refunded, toPrepare, cursor } = {}) {
      const open = (o: OrderDetail) =>
        o.refund === "unknown" ||
        (o.secondPayment?.outcome === null && !o.cancelledAt) ||
        (!o.cancelledAt && o.refund !== "refunded" &&
          [o.invoice, o.email, o.notice].some((s) => s === "failed" || s === "unknown"));
      const found = orders.filter(
        (o) => (!status || o.status === status) && (!needsAttention || open(o)) && (!refunded || o.refund === "refunded") &&
          (!toPrepare || (o.status === "paid" && !o.handedAt && !o.cancelledAt && o.refund === "none")),
      );
      const start = cursor ? found.findIndex((o) => o.id === cursor) + 1 : 0;
      const page = found.slice(start, start + PAGE_SIZE);
      const more = start + PAGE_SIZE < found.length;
      return { orders: page.map(toSummary), nextCursor: more ? page[page.length - 1].id : null };
    },
    async getOrder(id) {
      const order = orders.find((o) => o.id === id);
      return order ? structuredClone(order) : null;
    },
    async invoiceLink() {
      return null;
    },
    async retry(orderId, { what, confirmedNotSent }) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status !== "paid") return { ok: false, error: "not_paid" };
      if (order.cancelledAt || order.refund !== "none") return { ok: false, error: "not_retryable" };
      if (order[what] === "unknown" && confirmedNotSent !== true) {
        return { ok: false, error: "confirmation_required" };
      }
      if (order[what] !== "failed" && order[what] !== "unknown") {
        return { ok: false, error: "not_retryable" };
      }
      order[what] = "sent";
      return { ok: true, status: "sent" };
    },
    async setCancelled(orderId, cancelled) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status !== "paid") return { ok: false, error: "not_paid" };
      if ((order.cancelledAt !== null) !== cancelled) {
        record(`order:${orderId}`, { cancelled: !cancelled }, { cancelled });
        order.cancelledAt = cancelled ? clock().toISOString() : null;
      }
      return { ok: true, cancelledAt: order.cancelledAt };
    },
    async handOver(orderId, request) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      const before = order.handedAt !== null;
      if (request.done) {
        if (order.status !== "paid") return { ok: false, error: "not_paid" };
        if (order.cancelledAt || order.refund !== "none") return { ok: false, error: "closed" };
        if (before) return { ok: false, error: "already_done" };
      }
      if (before !== request.done) record(`order:${orderId}`, { handed: before }, { handed: request.done });
      Object.assign(order, {
        handedAt: request.done ? clock().toISOString() : null,
        tracking: request.done && order.method === "home" ? request.tracking : null,
        notice: !request.done ? "not_due" : request.notify ? "sent" : "skipped",
      } satisfies Partial<OrderDetail>);
      return { ok: true, notice: order.notice };
    },
    async recordPayment(orderId, { transactionId, sendDocuments }) {
      if (!/^[1-9]\d{3,14}$/.test(transactionId)) return { ok: false, error: "invalid_transaction" };
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status === "paid" && (order.paidWith !== "paypal" || (order.secondPayment && order.secondPayment.outcome !== "wrong_number"))) {
        return { ok: false, error: "already_paid" };
      }
      if (order.status !== "paid" && sendDocuments && !order.customer) return { ok: false, error: "invalid_request" };
      if (orders.some((o) => o.transactionId === transactionId)) return { ok: false, error: "transaction_used" };
      if (order.status === "paid") {
        order.secondPayment = { with: "hyp", transactionId, outcome: null, charged: { currency: "ILS", total: order.total } };
        order.typedTransactionId = transactionId;
        record<object>(`order:${orderId}`, { paidTwice: false }, { paidTwice: "hyp" });
        return { ok: true, invoice: order.invoice, email: order.email, paidTwice: true };
      }
      const sent = sendDocuments ? "sent" : "skipped";
      Object.assign(order, {
        status: "paid", paidAt: clock().toISOString(), paidWith: "hyp", transactionId, typedTransactionId: transactionId, invoice: sent, email: sent,
      } satisfies Partial<OrderDetail>);
      record(`order:${orderId}`, { paid: false }, { paid: true });
      return { ok: true, invoice: sent, email: sent };
    },
    async refund(orderId, amount) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status !== "paid") return { ok: false, error: "not_paid" };
      if (order.secondPayment?.outcome === null) return { ok: false, error: "paid_twice" };
      if (order.refund === "refunded") return { ok: false, error: "already_refunded" };
      if (order.refund === "unknown") return { ok: false, error: "unknown" };
      if (order.paidWith === "free") return { ok: false, error: "no_transaction" };
      if (amount !== (order.foreign ?? order).total) return { ok: false, error: "amount_mismatch" };
      const end = REFUND_ENDS[orderId] ?? (order.paidWith === "paypal" ? "refunded" : "cancelled");
      if (end === "refused") return { ok: false, error: "refused", reason: "not_allowed", code: "901" };
      if (end === "unknown") {
        order.refund = "unknown";
        record<object>(`order:${orderId}`, { refunded: false }, { refunded: "unknown" });
        return { ok: false, error: "unknown" };
      }
      const refundedAt = clock().toISOString();
      const refundTransactionId = end === "refunded" ? "500000001" : null;
      Object.assign(order, {
        refund: "refunded", refundedAt, refundHow: end, refundTransactionId,
      } satisfies Partial<OrderDetail>);
      record(`order:${orderId}`, { refunded: false }, { refunded: true });
      return { ok: true, refundedAt, how: end };
    },
    async resolveRefund(orderId, saw) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.refund !== "unknown") return { ok: false, error: "not_unknown" };
      const refundHow = saw === "nothing" ? null : saw;
      const refund = refundHow ? "refunded" : "none";
      const refundedAt = refundHow && clock().toISOString();
      Object.assign(order, { refund, refundedAt, refundHow } satisfies Partial<OrderDetail>);
      record<object>(`order:${orderId}`, { refunded: "unknown" }, { refunded: refundHow !== null });
      return { ok: true, refund, refundedAt };
    },
    async settleSecondPayment(orderId, { transactionId, outcome }) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      const { secondPayment: second, paidWith, transactionId: first } = order;
      if (!second || !paidWith || paidWith === "free" || !first) return { ok: false, error: "not_paid_twice" };
      if (second.outcome) return { ok: false, error: "already_settled" };
      const gone = [{ with: paidWith, transactionId: first }, second].find((p) => p.transactionId === transactionId);
      if (!gone) return { ok: false, error: "unknown_transaction" };
      if (outcome === "wrong_number" && transactionId !== order.typedTransactionId) return { ok: false, error: "payment_is_real" };
      if (gone !== second) Object.assign(order, { paidWith: second.with, transactionId: second.transactionId });
      const charged = gone.with === "paypal" && order.foreign
        ? { currency: order.foreign.currency, total: order.foreign.total }
        : { currency: "ILS" as const, total: order.total };
      order.secondPayment = { with: gone.with, transactionId, outcome, charged };
      if (gone.with === "paypal") order.foreign = null;
      const field = outcome === "given_back" ? "givenBack" : "wrongNumber";
      record<object>(`order:${orderId}`, { [field]: false }, { [field]: transactionId });
      return { ok: true };
    },
    async getStats(range) {
      const days = resolveRange(range, clock());
      return days
        ? { current: statsOf(orders, days), previous: statsOf(orders, previousDays(days)) }
        : null;
    },
    async getMarketing() {
      return structuredClone(marketing);
    },
    async getPicture(id) {
      return loaded.get(id) ?? fakePicture(id);
    },
    async importMarketing({ ads, adDays, visits, campaigns, pictures, spans, readAt }) {
      const state = { readAt, via: "file" as const, failedAt: null };
      loaded = new Map(pictures.map((picture) => [picture.id, picture]));
      marketing = { ads, adDays, visits, campaigns, pictures: [...loaded.keys()], sources: { ads: { ...spans.ads, ...state }, site: { ...spans.site, ...state } } };
    },
    async listAudit(subject) {
      return structuredClone(audit.filter((e) => !subject || e.subject === subject).slice(0, 100));
    },
  };
}
