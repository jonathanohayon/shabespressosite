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
import { shopDate } from "@/lib/catalog/dates";
import { baseShop } from "@/lib/catalog/base";
import { overrideErrors } from "@/lib/catalog/pricing";
import { seedOverride } from "@/lib/catalog/seed";
import type { ProductOverride } from "@/lib/catalog/types";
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

function sampleOrders(now: Date): OrderDetail[] {
  return Array.from({ length: 60 }, (_, i): OrderDetail => {
    const forgotten = i === 24;
    const product = products[i % products.length];
    const quantity = i % 7 === 0 ? 2 : 1;
    const pickup = i % 3 === 0;
    const country = pickup || i % 4 !== 0 ? "IL" : "FR";
    const shippingCost = pickup
      ? 0
      : country === "IL" ? HOME_DELIVERY_COST_IL : HOME_DELIVERY_COST_INTL;
    const subtotal = product.price * quantity;
    const status = i % 5 === 4 ? "created" : i % 11 === 10 ? "failed" : "paid";
    const createdAt = new Date(now.getTime() - i * 1.5 * DAY_MS).toISOString();
    const paid = status === "paid";
    return {
      id: `SBFAKE${String(i).padStart(4, "0")}`,
      status,
      createdAt,
      paidAt: paid ? createdAt : null,
      cancelledAt: i === 6 || i === 8 ? createdAt : null,
      refund: i === 8 ? "refunded" : i === 11 ? "unknown" : "none",
      refundedAt: i === 8 ? createdAt : null,
      refundHow: i === 8 ? "refunded" : null,
      customerName: forgotten ? null : `Test Buyer ${i + 1}`,
      total: subtotal + shippingCost,
      method: pickup ? "pickup" : "home",
      country,
      locale: LOCALES[i % LOCALES.length],
      invoice: !paid ? "not_due" : i === 1 ? "failed" : i === 2 ? "unknown" : "sent",
      email: !paid ? "not_due" : i === 3 ? "failed" : "sent",
      items: [{ productId: product.id, name: product.name, unitPrice: product.price, quantity }],
      subtotal,
      shippingCost,
      transactionId: paid ? String(900000 + i) : null,
      refundTransactionId: i === 8 ? "950008" : null,
      pickupCity: pickup ? PICKUP_CITIES[i % PICKUP_CITIES.length] : null,
      customer: forgotten ? null : {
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

function toSummary(order: OrderDetail): OrderSummary {
  const { id, status, createdAt, paidAt, cancelledAt, refund, refundedAt, refundHow, customerName, total, method, country, locale, invoice, email } = order;
  return { id, status, createdAt, paidAt, cancelledAt, refund, refundedAt, refundHow, customerName, total, method, country, locale, invoice, email };
}

/** Every made-up order is an attempt of its own. */
function statsOf(all: OrderDetail[], days: Days): Stats {
  const dayOf = (at: string) => shopDate(new Date(at));
  const started = all.map((o) => ({ ...o, day: dayOf(o.createdAt) }))
    .filter(({ day }) => day >= days.from && day <= days.to);
  const count = (status: string) => started.filter((o) => o.status === status).length;
  return computeStats(
    all.flatMap((o) => (o.paidAt && !o.cancelledAt && o.refund !== "refunded" ? [{ ...o, day: dayOf(o.paidAt) }] : [])),
    { paid: count("paid"), failed: count("failed"), notConfirmed: count("created") },
    days,
  );
}

export function createFakeAdminService(clock: () => Date = () => new Date()): AdminService {
  const orders = sampleOrders(clock());
  const overrides = new Map<string, ProductOverride>();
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
    async listOrders({ status, needsAttention, refunded, cursor } = {}) {
      const open = (o: OrderDetail) =>
        !o.cancelledAt && o.refund !== "refunded" && [o.invoice, o.email].some((s) => s === "failed" || s === "unknown");
      const found = orders.filter(
        (o) => (!status || o.status === status) && (!needsAttention || open(o)) && (!refunded || o.refund === "refunded"),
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
    async retry(orderId, { what, confirmedNotSent }) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status !== "paid") return { ok: false, error: "not_paid" };
      if (order.cancelledAt) return { ok: false, error: "not_retryable" };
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
    async recordPayment(orderId, { transactionId, sendDocuments }) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status === "paid") return { ok: false, error: "already_paid" };
      if (!/^\d+$/.test(transactionId)) return { ok: false, error: "invalid_transaction" };
      if (transactionId === "1111") return { ok: false, error: "transaction_used" };
      record(`order:${orderId}`, { paid: false }, { paid: true });
      order.status = "paid";
      order.paidAt = clock().toISOString();
      order.invoice = sendDocuments ? "sent" : "skipped";
      order.email = !sendDocuments ? "skipped" : transactionId === "2222" ? "failed" : "sent";
      return { ok: true, invoice: order.invoice, email: order.email };
    },
    async refund(orderId, { amount }) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "not_found" };
      if (order.status !== "paid") return { ok: false, error: "not_paid" };
      if (order.refund === "refunded") return { ok: false, error: "already_refunded" };
      if (order.refund !== "none") return { ok: false, error: order.refund === "unknown" ? "unknown" : "in_progress" };
      if (amount !== order.total) return { ok: false, error: "amount_mismatch" };
      if (orderId === "SBFAKE0001") return { ok: false, error: "refused", reason: "not_allowed", code: "4" };
      if (orderId === "SBFAKE0002") {
        order.refund = "unknown";
        return { ok: false, error: "unknown" };
      }
      record(`order:${orderId}`, { refunded: false }, { refunded: true });
      order.refund = "refunded";
      order.refundedAt = clock().toISOString();
      order.refundHow = orderId === "SBFAKE0000" ? "cancelled" : "refunded";
      return { ok: true, refundedAt: order.refundedAt, how: order.refundHow };
    },
    async getStats(range) {
      const days = resolveRange(range, clock());
      return days
        ? { current: statsOf(orders, days), previous: statsOf(orders, previousDays(days)) }
        : null;
    },
    async listAudit(subject) {
      return structuredClone(audit.filter((e) => !subject || e.subject === subject).slice(0, 100));
    },
  };
}
