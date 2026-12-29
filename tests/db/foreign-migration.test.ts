import { Client } from "pg";
import { expect, it, vi } from "vitest";

vi.mock("@/config/payment", async (load) => ({
  ...(await load<typeof import("@/config/payment")>()),
  FOREIGN_OPEN: { USD: true, EUR: true },
}));

import { CUSTOMS_RATES, UNCONFIRMED_RATES } from "@/config/customs";
import { adminService } from "@/lib/admin/service";
import { MIGRATIONS } from "@/lib/db/migrations";
import { getRates } from "@/lib/orders/rates";

const DOLLARS = { unitPrices: { soprano: 75 }, shippingCost: 23, subtotal: 75, total: 98, rate: 3.333, rateDate: "2026-12-22T13:20:05.109Z" };

it("keeps orders in shekels and in dollars, while the version before still runs", async () => {
  const old = new Client({ connectionString: process.env.DATABASE_URL });
  await old.connect();
  await old.query("CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  for (const { id, sql } of MIGRATIONS.slice(0, MIGRATIONS.findIndex(({ id }) => id.startsWith("015")))) {
    await old.query(sql);
    await old.query("INSERT INTO schema_migrations (id) VALUES ($1)", [id]);
  }
  const add = (id: string, dollars: object | null) =>
    old.query(
      `INSERT INTO orders (id, attempt_id, status, paid_at, paid_with, paypal_capture_id, locale, method, country, items,
                           subtotal_agorot, shipping_agorot, total_agorot, customer, dollars)
       VALUES ($1, $1, 'paid', now(), 'paypal', $1, 'en', 'home', $2, $3, 24900, 7500, 32400, $4, $5)`,
      [
        id, dollars ? "US" : "IL",
        JSON.stringify([{ product: { id: "soprano", name: "Soprano", price: 249 }, quantity: 1 }]),
        JSON.stringify({ firstName: "Dana", lastName: "Testfield", email: "dana@example.test", phone: "0", address: "1", city: "S", country: "US" }),
        dollars && JSON.stringify(dollars),
      ],
    );
  await add("SBSHEKELS", null);
  await add("SBDOLLARS", DOLLARS);
  await old.query("INSERT INTO dollar_rate (rate, published_at) VALUES (33330, now())");
  await old.query(`INSERT INTO shop_values VALUES ('settings', '{"kept":1}')`);
  const before = (await old.query("SELECT * FROM orders ORDER BY id")).rows;

  // The first query of the new version migrates.
  expect((await getRates()).USD?.tenThousandths).toBe(33330);
  expect(await adminService.getOrder("SBSHEKELS")).toMatchObject({ total: 324, foreign: null });
  expect(await adminService.getOrder("SBDOLLARS")).toMatchObject({ total: 324, foreign: { currency: "USD", ...DOLLARS } });
  expect((await old.query("SELECT value FROM shop_values")).rows).toEqual([{ value: { kept: 1, customs: [...CUSTOMS_RATES, ...UNCONFIRMED_RATES] } }]);
  const after = (await old.query("SELECT * FROM orders ORDER BY id")).rows;
  expect(after).toEqual(before.map((row) => ({ ...row, discount_agorot: 0, coupon_id: null, coupon: null, confirmation: null, invoice_by: null, invoice_number: null, invoice_url: null, handed_at: null, tracking: null, notice: "not_due", notice_at: null, customs_agorot: 0, foreign_amounts: row.dollars && { currency: "USD", ...DOLLARS } })));

  // What the version before does goes on working: read, add an order, keep its rate.
  await add("SBMEANWHILE", null);
  expect((await old.query("SELECT dollars FROM orders WHERE id = 'SBDOLLARS'")).rows).toEqual([{ dollars: DOLLARS }]);
  await old.query(
    `INSERT INTO dollar_rate (rate, published_at) VALUES (33400, now())
     ON CONFLICT (only_row) DO UPDATE SET rate = 33400, published_at = now(), jumped = false`,
  );
  expect(await adminService.getOrder("SBMEANWHILE")).toMatchObject({ total: 324, foreign: null });
  await old.end();
});
