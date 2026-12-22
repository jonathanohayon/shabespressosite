/** The admin's real data. Orders today; products, settings and figures come next. */
import "server-only";

import { send } from "@/lib/orders/fulfil";
import { claimRetry, findOrder, listOrders } from "@/lib/orders/store";
import { AdminUnavailableError } from "./errors";
import type { AdminService, OrderDetail, OrderSummary } from "./types";

const PAGE_SIZE = 20;

type Found = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

const toSummary = (order: Found): OrderSummary => ({
  id: order.id,
  status: order.status,
  createdAt: order.createdAt.toISOString(),
  paidAt: order.paidAt?.toISOString() ?? null,
  customerName: order.customer && `${order.customer.firstName} ${order.customer.lastName}`,
  total: order.total,
  method: order.shipping.method,
  country: order.country,
  locale: order.locale,
  invoice: order.invoice,
  email: order.email,
});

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
  pickupCity: order.shipping.method === "pickup" ? order.shipping.pickupCity : null,
  customer: order.customer,
});

const notYet = async (): Promise<never> => {
  throw new AdminUnavailableError();
};

export const adminService: AdminService = {
  async listOrders({ status, needsAttention, cursor } = {}) {
    const found = await listOrders({ status, needsAttention, after: cursor, limit: PAGE_SIZE });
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
  async retry(orderId, { what, confirmedNotSent }) {
    const claim = await claimRetry(orderId, what, confirmedNotSent === true);
    return claim.ok ? { ok: true, status: await send(claim.order, what) } : claim;
  },
  listProducts: notYet,
  saveProduct: notYet,
  getSettings: notYet,
  saveSettings: notYet,
  getStats: notYet,
  listAudit: notYet,
};
