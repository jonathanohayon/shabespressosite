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
import { pickupCityLabel } from "@/lib/cities";
import { addDays, shopDate } from "@/lib/catalog/dates";
import { MAX_PRICE, overrideErrors, toSellable } from "@/lib/catalog/pricing";
import { seedOverride } from "@/lib/catalog/seed";
import type { ProductOverride } from "@/lib/catalog/types";
import { products } from "@/lib/products";
import { previousDays, resolveRange, type Days } from "./range";
import type {
  AdminProduct,
  AdminService,
  AuditEntry,
  Breakdown,
  OrderDetail,
  OrderSummary,
  SettingsSaveError,
  ShopSettings,
  Stats,
} from "./types";

const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

function sampleOrders(now: Date): OrderDetail[] {
  return Array.from({ length: 60 }, (_, i): OrderDetail => {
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
      customerName: `Test Buyer ${i + 1}`,
      total: subtotal + shippingCost,
      method: pickup ? "pickup" : "home",
      country,
      locale: LOCALES[i % LOCALES.length],
      invoice: !paid ? "not_due" : i === 1 ? "failed" : i === 2 ? "unknown" : "sent",
      email: !paid ? "not_due" : i === 3 ? "failed" : "sent",
      items: [{ productId: product.id, name: product.name, unitPrice: product.price, quantity }],
      subtotal,
      shippingCost,
      pickupCity: pickup ? PICKUP_CITIES[i % PICKUP_CITIES.length] : null,
      customer: {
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
  const { id, status, createdAt, paidAt, customerName, total, method, country, locale, invoice, email } = order;
  return { id, status, createdAt, paidAt, customerName, total, method, country, locale, invoice, email };
}

function breakdown(orders: OrderDetail[], key: (order: OrderDetail) => string): Breakdown[] {
  const rows = new Map<string, Breakdown>();
  for (const order of orders) {
    const row = rows.get(key(order)) ?? { key: key(order), revenue: 0, orders: 0 };
    row.revenue += order.total;
    row.orders += 1;
    rows.set(row.key, row);
  }
  return [...rows.values()].sort((a, b) => b.revenue - a.revenue);
}

function computeStats(all: OrderDetail[], { from, to }: Days): Stats {
  const within = (at: string | null) => {
    if (!at) return false;
    const day = shopDate(new Date(at));
    return day >= from && day <= to;
  };
  const paid = all.filter((o) => o.status === "paid" && within(o.paidAt));
  const started = all.filter((o) => within(o.createdAt));
  const count = (status: string) => started.filter((o) => o.status === status).length;
  const revenue = paid.reduce((sum, o) => sum + o.total, 0);

  const perDay: Stats["perDay"] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const day = paid.filter((o) => shopDate(new Date(o.paidAt!)) === date);
    perDay.push({ date, revenue: day.reduce((s, o) => s + o.total, 0), orders: day.length });
  }

  const byProduct = products
    .map(({ id, name }) => {
      const lines = paid.flatMap((o) => o.items).filter((line) => line.productId === id);
      return {
        productId: id,
        name,
        revenue: lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0),
        quantity: lines.reduce((s, l) => s + l.quantity, 0),
      };
    })
    .filter((row) => row.quantity > 0)
    .sort((a, b) => b.revenue - a.revenue);

  return {
    from,
    to,
    revenue,
    deliveryRevenue: paid.reduce((sum, o) => sum + o.shippingCost, 0),
    paidOrders: paid.length,
    averageBasket: paid.length ? Math.round(revenue / paid.length) : null,
    perDay,
    byProduct,
    byMethod: breakdown(paid, (o) => o.method),
    byLocale: breakdown(paid, (o) => o.locale),
    byCountry: breakdown(paid, (o) => o.country),
    funnel: {
      attempts: started.length,
      paid: count("paid"),
      failed: count("failed"),
      notConfirmed: count("created"),
      conversion: started.length ? count("paid") / started.length : null,
    },
  };
}

function settingsErrors({ delivery, pickupPoints, orderCopyEmail, banner }: ShopSettings) {
  const errors: SettingsSaveError[] = [];
  const isFee = (fee: number) => Number.isInteger(fee) && fee >= 0 && fee <= MAX_PRICE;
  const complete = (text: ShopSettings["banner"]["text"]) => LOCALES.every((l) => text[l].trim());
  if (!isFee(delivery.israel) || !isFee(delivery.international)) errors.push("invalid_delivery_fee");
  const ids = new Set(pickupPoints.map((p) => p.id));
  if (ids.size !== pickupPoints.length || !pickupPoints.every((p) => p.id && complete(p.name))) {
    errors.push("invalid_pickup_point");
  }
  if (orderCopyEmail !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orderCopyEmail)) {
    errors.push("invalid_order_copy_email");
  }
  if (banner.enabled && !complete(banner.text)) errors.push("invalid_banner");
  return errors;
}

export function createFakeAdminService(clock: () => Date = () => new Date()): AdminService {
  const orders = sampleOrders(clock());
  const overrides = new Map<string, ProductOverride>();
  const audit: AuditEntry[] = [];
  let settings: ShopSettings = {
    delivery: { israel: HOME_DELIVERY_COST_IL, international: HOME_DELIVERY_COST_INTL },
    pickupPoints: PICKUP_CITIES.map((id) => ({
      id,
      name: {
        fr: pickupCityLabel(id, "fr"),
        en: pickupCityLabel(id, "en"),
        he: pickupCityLabel(id, "he"),
      },
      active: true,
    })),
    orderCopyEmail: "shop@example.test",
    banner: { enabled: false, text: { fr: "", en: "", he: "" } },
  };

  function record<T extends object>(subject: string, before: T, after: T) {
    for (const field of Object.keys(after) as (keyof T & string)[]) {
      if (JSON.stringify(before[field]) === JSON.stringify(after[field])) continue;
      audit.unshift({
        at: clock().toISOString(),
        subject,
        field,
        oldValue: before[field],
        newValue: after[field],
      });
    }
  }

  function adminProduct(id: string): AdminProduct | null {
    const base = products.find((p) => p.id === id);
    if (!base) return null;
    const override = overrides.get(id) ?? seedOverride(id);
    const { price, regularPrice, originalPrice, sale, available } = toSellable(base, override, clock());
    return {
      id,
      name: base.name,
      basePrice: base.price,
      override: structuredClone(override),
      current: { price, regularPrice, originalPrice, sale, available },
    };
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
      const errors = settingsErrors(next);
      if (errors.length) return { ok: false, errors };
      record("settings", settings, next);
      settings = structuredClone(next);
      return { ok: true, value: structuredClone(settings) };
    },
    async listOrders({ status, needsAttention, cursor } = {}) {
      const open = (o: OrderDetail) =>
        [o.invoice, o.email].some((s) => s === "failed" || s === "unknown");
      const found = orders.filter(
        (o) => (!status || o.status === status) && (!needsAttention || open(o)),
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
      if (order[what] === "unknown" && confirmedNotSent !== true) {
        return { ok: false, error: "confirmation_required" };
      }
      if (order[what] !== "failed" && order[what] !== "unknown") {
        return { ok: false, error: "not_retryable" };
      }
      order[what] = "sent";
      return { ok: true, status: "sent" };
    },
    async getStats(range) {
      const days = resolveRange(range, clock());
      return days
        ? { current: computeStats(orders, days), previous: computeStats(orders, previousDays(days)) }
        : null;
    },
    async listAudit() {
      return structuredClone(audit.slice(0, 100));
    },
  };
}
