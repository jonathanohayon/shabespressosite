/** The dashboard's figures, computed once for the real admin and the made-up one. Pure. */

import { addDays, type ShopDate } from "@/lib/catalog/dates";
import type { Days } from "./range";
import type { Breakdown, OrderDetail, Stats } from "./types";

export type PaidOrder = Pick<
  OrderDetail,
  "total" | "shippingCost" | "method" | "locale" | "country"
> & {
  /** `discount`: what a coupon took off the line, in shekels. */
  items: (OrderDetail["items"][number] & { discount?: number })[];
  /** The shop's calendar day of the payment. */
  day: ShopDate;
};

export type Attempts = { paid: number; failed: number; notConfirmed: number };

const sum = <T>(rows: T[], value: (row: T) => number) =>
  rows.reduce((total, row) => total + value(row), 0);

function groupBy<T>(rows: T[], key: (row: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return [...groups];
}

const byRevenue = (a: { revenue: number }, b: { revenue: number }) => b.revenue - a.revenue;

const breakdown = (orders: PaidOrder[], key: (order: PaidOrder) => string): Breakdown[] =>
  groupBy(orders, key)
    .map(([k, group]) => ({ key: k, revenue: sum(group, (o) => o.total), orders: group.length }))
    .sort(byRevenue);

/** `orders` may cover more days than the range; `attempts` is for the range only. */
export function computeStats(orders: PaidOrder[], attempts: Attempts, { from, to }: Days): Stats {
  const paid = orders.filter(({ day }) => day >= from && day <= to);
  const revenue = sum(paid, (o) => o.total);
  const byDay = new Map(groupBy(paid, (o) => o.day));

  const perDay: Stats["perDay"] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const day = byDay.get(date) ?? [];
    perDay.push({ date, revenue: sum(day, (o) => o.total), orders: day.length });
  }

  const started = attempts.paid + attempts.failed + attempts.notConfirmed;
  return {
    from,
    to,
    revenue,
    deliveryRevenue: sum(paid, (o) => o.shippingCost),
    paidOrders: paid.length,
    averageBasket: paid.length ? Math.round(revenue / paid.length) : null,
    perDay,
    byProduct: groupBy(paid.flatMap((o) => o.items), (line) => line.productId)
      .map(([productId, lines]) => ({
        productId,
        name: lines[0].name,
        revenue: Math.round(sum(lines, (l) => l.unitPrice * l.quantity - (l.discount ?? 0))),
        quantity: sum(lines, (l) => l.quantity),
      }))
      .sort(byRevenue),
    byMethod: breakdown(paid, (o) => o.method),
    byLocale: breakdown(paid, (o) => o.locale),
    byCountry: breakdown(paid, (o) => o.country),
    funnel: { attempts: started, ...attempts, conversion: started ? attempts.paid / started : null },
  };
}
