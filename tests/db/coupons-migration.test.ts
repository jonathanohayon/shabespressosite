import { Client } from "pg";
import { expect, it } from "vitest";
import { adminService } from "@/lib/admin/service";
import { MIGRATIONS } from "@/lib/db/migrations";

const RULE = "violates check constraint";

it("keeps every order, checks them against the new total, and lets the version before go on", async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query("CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const at = MIGRATIONS.findIndex(({ id }) => id === "017-coupons");
  for (const { id, sql } of MIGRATIONS.slice(0, at)) {
    await db.query(sql);
    await db.query("INSERT INTO schema_migrations (id) VALUES ($1)", [id]);
  }
  /** Word for word what the version before sends. */
  const before = async (id: string, total = 32_400) => {
    await db.query(
      `INSERT INTO orders (id, attempt_id, locale, method, pickup_city, country, items,
                         subtotal_agorot, shipping_agorot, total_agorot, customer,
                         marketing_accepted, marketing_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [id, id, "fr", "home", null, "IL", JSON.stringify([{ product: { id: "s", name: "S", price: 249 }, quantity: 1 }]), 24_900, 7_500, total, "{}", false, null],
    );
  };
  const pay = (id: string, means: string) =>
    db.query(
      `UPDATE orders SET status = 'paid', paid_at = now(), paid_with = $2, ${means === "paypal" ? "paypal_capture_id" : "hyp_id"} = $1,
              invoice = 'pending', invoice_at = now(), email = 'pending', email_at = now() WHERE id = $1`,
      [id, means],
    );
  await before("SBOLD1");
  await before("SBOLD2");
  await pay("SBOLD2", "hyp");
  await expect(before("SBWRONG", 1)).rejects.toThrow(RULE);
  const rows = (await db.query("SELECT * FROM orders ORDER BY id")).rows;

  expect(await adminService.listCoupons()).toEqual([]); // the first query of the new version migrates
  expect((await db.query("SELECT * FROM orders ORDER BY id")).rows).toEqual(
    rows.map((row) => ({ ...row, discount_agorot: 0, coupon_id: null, coupon: null, confirmation: null, invoice_by: null, invoice_number: null, invoice_url: null, handed_at: null, tracking: null, notice: "not_due", notice_at: null, customs_agorot: 0 })),
  );
  expect((await db.query("SELECT conname FROM pg_constraint WHERE conrelid = 'orders'::regclass AND NOT convalidated")).rows).toEqual([]);

  await before("SBNEW1");
  await pay("SBNEW1", "hyp");
  await before("SBNEW2");
  await pay("SBNEW2", "paypal");
  await expect(before("SBWRONG", 1)).rejects.toThrow(RULE);

  const { rows: [{ id: coupon }] } = await db.query(
    `INSERT INTO coupons (code, code_key, name, type, value, once_per_order, starts_on, once_per_customer)
     VALUES ('A', 'a', 'A', 'percent', 100, false, '2026-01-01', false) RETURNING id`,
  );
  const discounted = (discount: number, total: number, with_ = coupon) =>
    db.query("UPDATE orders SET discount_agorot = $1, total_agorot = $2, coupon_id = $3, coupon = $4 WHERE id = 'SBOLD1'", [
      discount, total, with_, with_ && "{}",
    ]);
  await discounted(2_500, 29_900);
  for (const [discount, total, with_] of [[-100, 32_500, coupon], [25_000, 7_400, coupon], [2_500, 32_400, coupon], [2_500, 29_900, null]] as const) {
    await expect(discounted(discount, total, with_)).rejects.toThrow(RULE);
  }
  await expect(pay("SBOLD1", "free")).rejects.toThrow(RULE);
  await db.end();
});
