import { CUSTOMS_RATES, UNCONFIRMED_RATES } from "@/config/customs";

/**
 * Applied in order, once each, at start. Never edit one that has reached
 * `main`: add another. Running containers overlap during a deploy, so a change
 * must keep the previous version of the code working.
 */
export const MIGRATIONS: readonly { id: string; sql: string }[] = [
  {
    id: "001-admin-login-attempts",
    sql: `
      CREATE TABLE admin_login_attempts (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        ip text NOT NULL,
        at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX admin_login_attempts_at ON admin_login_attempts (at);
    `,
  },
  {
    // `customer` is emptied after 30 days for orders that were never paid.
    // `*_at` is the last change of the status next to it.
    id: "002-orders",
    sql: `
      CREATE TABLE orders (
        id text PRIMARY KEY,
        attempt_id text NOT NULL,
        status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
        locale text NOT NULL,
        method text NOT NULL CHECK (method IN ('pickup', 'home')),
        pickup_city text,
        country text NOT NULL,
        items jsonb NOT NULL,
        subtotal_agorot integer NOT NULL CHECK (subtotal_agorot > 0),
        shipping_agorot integer NOT NULL CHECK (shipping_agorot >= 0),
        total_agorot integer NOT NULL CHECK (total_agorot = subtotal_agorot + shipping_agorot),
        customer jsonb,
        hyp_id text UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        paid_at timestamptz,
        invoice text NOT NULL DEFAULT 'not_due'
          CHECK (invoice IN ('not_due', 'pending', 'sent', 'failed', 'unknown')),
        invoice_at timestamptz,
        email text NOT NULL DEFAULT 'not_due'
          CHECK (email IN ('not_due', 'pending', 'sent', 'failed', 'unknown')),
        email_at timestamptz,
        CHECK ((status = 'paid') = (paid_at IS NOT NULL))
      );
      CREATE INDEX orders_newest ON orders (created_at DESC, id DESC);
      CREATE INDEX orders_paid_at ON orders (paid_at) WHERE status = 'paid';
    `,
  },
  {
    // One row at most. Sessions opened before this time are over.
    id: "003-admin-sign-out",
    sql: `
      CREATE TABLE admin_sign_out (
        only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
        at_ms bigint NOT NULL
      );
    `,
  },
  {
    // The daily e-mail about unconfirmed orders: one row per day it was sent.
    id: "004-unconfirmed-report",
    sql: `
      ALTER TABLE orders ADD COLUMN reported_at timestamptz;
      CREATE TABLE unconfirmed_reports (day date PRIMARY KEY);
    `,
  },
  {
    // What the admin changed: "settings" and "product:<id>", with their history.
    id: "005-shop-values",
    sql: `
      CREATE TABLE shop_values (key text PRIMARY KEY, value jsonb NOT NULL);
      CREATE TABLE shop_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        at timestamptz NOT NULL DEFAULT now(),
        subject text NOT NULL,
        field text NOT NULL,
        old_value jsonb NOT NULL,
        new_value jsonb NOT NULL
      );
    `,
  },
  {
    // The marketing box at checkout. Its language and time are the order's own
    // `locale` and `created_at`. No version = the box was not shown = no.
    id: "006-marketing-consent",
    sql: `
      ALTER TABLE orders
        ADD COLUMN marketing_accepted boolean NOT NULL DEFAULT false,
        ADD COLUMN marketing_version text,
        ADD CHECK (NOT marketing_accepted OR marketing_version IS NOT NULL);
    `,
  },
  {
    // One row per e-mail sent after a purchase; the token is its unsubscribe
    // link. An address that opted out gets none, whatever it orders later.
    id: "007-follow-ups",
    sql: `
      CREATE TABLE follow_ups (
        order_id text NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('tips', 'review')),
        token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
        at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (order_id, kind)
      );
      CREATE TABLE email_opt_outs (
        email text PRIMARY KEY,
        at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
  {
    // Set by hand in the admin. The order stays paid: only Hyp refunds.
    id: "008-cancelled-orders",
    sql: `
      ALTER TABLE orders
        ADD COLUMN cancelled_at timestamptz,
        ADD CHECK (cancelled_at IS NULL OR status = 'paid');
    `,
  },
  {
    // 'skipped': the owner recorded the payment and chose to send nothing.
    // `refund` is saved as pending before Hyp is asked, so it is asked once.
    id: "009-refunds",
    sql: `
      ALTER TABLE orders
        DROP CONSTRAINT orders_invoice_check,
        DROP CONSTRAINT orders_email_check,
        ADD CONSTRAINT orders_invoice_check
          CHECK (invoice IN ('not_due', 'pending', 'sent', 'failed', 'unknown', 'skipped')),
        ADD CONSTRAINT orders_email_check
          CHECK (email IN ('not_due', 'pending', 'sent', 'failed', 'unknown', 'skipped')),
        ADD COLUMN refund text NOT NULL DEFAULT 'none'
          CHECK (refund IN ('none', 'pending', 'refunded', 'unknown')),
        ADD COLUMN refund_at timestamptz,
        ADD COLUMN refund_how text CHECK (refund_how IN ('cancelled', 'refunded')),
        ADD COLUMN refund_hyp_id text,
        ADD CHECK (refund = 'none' OR status = 'paid'),
        ADD CHECK ((refund = 'refunded') = (refund_how IS NOT NULL));
    `,
  },
  {
    // Set once an unknown refund was ended by hand: from then on the site may
    // still cancel the payment at Hyp, but never asks for a second transaction.
    id: "010-refund-doubted",
    sql: `ALTER TABLE orders ADD COLUMN refund_doubted boolean NOT NULL DEFAULT false;`,
  },
  {
    // `paid_with` is null on orders paid before PayPal: those are Hyp's.
    // `second_*`: another payment for an order already paid. One is to give back.
    id: "011-paypal",
    sql: `
      ALTER TABLE orders
        ADD COLUMN paid_with text CHECK (paid_with IN ('hyp', 'paypal')),
        ADD COLUMN paypal_order_id text UNIQUE,
        ADD COLUMN paypal_capture_id text UNIQUE,
        ADD COLUMN second_with text CHECK (second_with IN ('hyp', 'paypal')),
        ADD COLUMN second_id text,
        ADD CHECK ((second_with IS NULL) = (second_id IS NULL)),
        ADD CHECK (second_with IS NULL OR status = 'paid');
      CREATE INDEX orders_attempt ON orders (attempt_id);
    `,
  },
  {
    // Once set, `second_*` is the payment that went away, and the order's own
    // columns hold the one that stays. `typed_id`: Hyp's number as the owner typed
    // it, the only kind that can be wrong.
    id: "012-second-payment-outcome",
    sql: `
      ALTER TABLE orders
        ADD COLUMN second_outcome text CHECK (second_outcome IN ('given_back', 'wrong_number')),
        ADD CHECK (second_outcome IS NULL OR second_with IS NOT NULL),
        ADD COLUMN typed_id text;
      UPDATE orders SET typed_id = hyp_id
       WHERE EXISTS (SELECT 1 FROM shop_history WHERE subject = 'order:' || orders.id AND field = 'paid');
    `,
  },
  {
    // One row: the last good rate, in ten-thousandths of a shekel for one dollar.
    // `jumped`: the Bank now gives one too far from it, so no prices in dollars.
    id: "013-dollar-rate",
    sql: `
      CREATE TABLE dollar_rate (
        only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
        rate integer NOT NULL CHECK (rate > 0),
        published_at timestamptz NOT NULL,
        jumped boolean NOT NULL DEFAULT false
      );
    `,
  },
  {
    // `DollarAmounts`: what PayPal charges for this order. null = shekels. The
    // columns in agorot always hold the shekel value, the only one ever added up.
    id: "014-order-dollars",
    sql: `ALTER TABLE orders ADD COLUMN dollars jsonb;`,
  },
  {
    // One place for dollars and euros: `ForeignAmounts`, null = shekels. The version
    // before still reads and writes `dollars` and `dollar_rate`, so both stay as they are.
    id: "015-foreign-currencies",
    sql: `
      ALTER TABLE orders ADD COLUMN foreign_amounts jsonb;
      UPDATE orders SET foreign_amounts = jsonb_build_object('currency', 'USD') || dollars WHERE dollars IS NOT NULL;
      CREATE TABLE exchange_rates (
        currency text PRIMARY KEY CHECK (currency IN ('USD', 'EUR')),
        rate integer NOT NULL CHECK (rate > 0),
        published_at timestamptz NOT NULL,
        jumped boolean NOT NULL DEFAULT false
      );
      INSERT INTO exchange_rates (currency, rate, published_at, jumped)
        SELECT 'USD', rate, published_at, jumped FROM dollar_rate;
    `,
  },
  {
    // One line while PayPal is asked to take the money of an order, and for as long as
    // its answer is unclear. No other order of the same attempt is charged meanwhile.
    id: "016-paypal-captures",
    sql: `
      CREATE TABLE paypal_captures (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        order_id text NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
        paypal_order_id text NOT NULL,
        at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX paypal_captures_order ON paypal_captures (order_id);
    `,
  },
  {
    // `code_key`: the code as it is compared. A deleted coupon stays, for the orders that
    // name it. On an order, `coupon` is a copy: later changes of the coupon do not reach it.
    // The total's old rule had no name of ours, so it is found by what it says; the new one
    // means the same without a discount, which is all the version before writes.
    id: "017-coupons",
    sql: `
      CREATE TABLE coupons (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code text NOT NULL,
        code_key text NOT NULL,
        name text NOT NULL,
        type text NOT NULL CHECK (type IN ('amount', 'percent', 'free_shipping')),
        value integer NOT NULL,
        product_id text,
        minimum_subtotal integer CHECK (minimum_subtotal > 0),
        once_per_order boolean NOT NULL,
        starts_on text NOT NULL,
        ends_on text CHECK (ends_on >= starts_on),
        max_uses integer CHECK (max_uses > 0),
        once_per_customer boolean NOT NULL,
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        CHECK (CASE type WHEN 'percent' THEN value BETWEEN 1 AND 100 WHEN 'amount' THEN value > 0 ELSE value = 0 END),
        CHECK (type = 'free_shipping' OR minimum_subtotal IS NULL OR (product_id IS NULL AND NOT once_per_order))
      );
      CREATE UNIQUE INDEX coupons_code ON coupons (code_key) WHERE deleted_at IS NULL;

      ALTER TABLE orders
        ADD COLUMN discount_agorot integer NOT NULL DEFAULT 0
          CONSTRAINT orders_discount CHECK (discount_agorot BETWEEN 0 AND subtotal_agorot),
        ADD COLUMN coupon_id bigint REFERENCES coupons (id),
        ADD COLUMN coupon jsonb,
        ADD CONSTRAINT orders_coupon CHECK ((coupon IS NULL) = (coupon_id IS NULL) AND (discount_agorot = 0 OR coupon IS NOT NULL));
      CREATE INDEX orders_coupon_id ON orders (coupon_id) WHERE coupon_id IS NOT NULL;

      DO $$
      DECLARE old_rule text;
      BEGIN
        SELECT conname INTO STRICT old_rule FROM pg_constraint
         WHERE conrelid = 'orders'::regclass AND contype = 'c'
           AND pg_get_constraintdef(oid) LIKE '%total_agorot = (subtotal_agorot + shipping_agorot)%';
        EXECUTE format('ALTER TABLE orders DROP CONSTRAINT %I', old_rule);
      END $$;
      ALTER TABLE orders
        ADD CONSTRAINT orders_total CHECK (total_agorot = subtotal_agorot - discount_agorot + shipping_agorot),
        DROP CONSTRAINT orders_paid_with_check,
        ADD CONSTRAINT orders_paid_with_check CHECK (paid_with IN ('hyp', 'paypal', 'free')),
        ADD CONSTRAINT orders_free CHECK (paid_with IS DISTINCT FROM 'free' OR total_agorot = 0);
    `,
  },
  {
    // `confirmation`: how the buyer of a free order finds it again. `coupon_tries`: wrong codes only.
    id: "018-coupon-checkout",
    sql: `
      ALTER TABLE orders ADD COLUMN confirmation text UNIQUE;
      CREATE TABLE coupon_tries (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        ip text NOT NULL,
        at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX coupon_tries_at ON coupon_tries (at);
    `,
  },
  {
    // `invoice_by`: 'hyp' when the card's payment page was opened with an invoice by Hyp.
    // Null = Yeshinvoice, as before. Number and address: what Yeshinvoice answered.
    id: "019-invoice-document",
    sql: `
      ALTER TABLE orders
        ADD COLUMN invoice_by text CHECK (invoice_by IN ('hyp', 'yeshinvoice')),
        ADD COLUMN invoice_number text,
        ADD COLUMN invoice_url text;
    `,
  },
  {
    // `handed_at`: given to the carrier, or ready at the pickup point. `notice`: the e-mail that says so.
    id: "020-order-handover",
    sql: `
      ALTER TABLE orders
        ADD COLUMN handed_at timestamptz,
        ADD COLUMN tracking text,
        ADD COLUMN notice text NOT NULL DEFAULT 'not_due'
          CHECK (notice IN ('not_due', 'pending', 'sent', 'failed', 'unknown', 'skipped')),
        ADD COLUMN notice_at timestamptz;
    `,
  },
  {
    // The part of `shipping_agorot` that is customs fees. The rates join the saved settings.
    id: "021-customs",
    sql: `
      ALTER TABLE orders
        ADD COLUMN customs_agorot integer NOT NULL DEFAULT 0
          CHECK (customs_agorot >= 0 AND customs_agorot <= shipping_agorot);
      UPDATE shop_values SET value = value || '${JSON.stringify({ customs: CUSTOMS_RATES })}'::jsonb
        WHERE key = 'settings' AND NOT value ? 'customs';
    `,
  },
  {
    // Only the countries that the owner has not added.
    id: "022-more-customs",
    sql: UNCONFIRMED_RATES.map(
      (rate) => `
      UPDATE shop_values SET value = jsonb_set(value, '{customs}', (value->'customs') || '${JSON.stringify([rate])}'::jsonb)
        WHERE key = 'settings' AND value ? 'customs'
          AND NOT value->'customs' @> '${JSON.stringify([{ country: rate.country }])}'::jsonb;`,
    ).join(""),
  },
  {
    // Two more kinds of coupons. The checks that list the kinds are replaced; no coupon changes.
    id: "023-coupon-types",
    sql: `
      ALTER TABLE coupons ADD COLUMN free_quantity integer;
      DO $$
      DECLARE old_rule text;
      BEGIN
        FOR old_rule IN
          SELECT conname FROM pg_constraint
           WHERE conrelid = 'coupons'::regclass AND contype = 'c'
             AND (pg_get_constraintdef(oid) LIKE '%free_shipping%' OR pg_get_constraintdef(oid) LIKE '%percent%')
        LOOP
          EXECUTE format('ALTER TABLE coupons DROP CONSTRAINT %I', old_rule);
        END LOOP;
      END $$;
      ALTER TABLE coupons
        ADD CONSTRAINT coupons_type CHECK (type IN ('amount', 'percent', 'free_shipping', 'fixed_price', 'buy_get')),
        ADD CONSTRAINT coupons_value CHECK (CASE type WHEN 'percent' THEN value BETWEEN 1 AND 100 WHEN 'free_shipping' THEN value = 0 ELSE value > 0 END),
        ADD CONSTRAINT coupons_free_quantity CHECK (CASE type WHEN 'buy_get' THEN free_quantity IS NOT NULL AND free_quantity > 0 ELSE free_quantity IS NULL END),
        ADD CONSTRAINT coupons_minimum CHECK (type = 'free_shipping' OR minimum_subtotal IS NULL OR (product_id IS NULL AND NOT once_per_order)),
        ADD CONSTRAINT coupons_fixed_price CHECK (type <> 'fixed_price' OR product_id IS NOT NULL),
        ADD CONSTRAINT coupons_buy_get CHECK (type <> 'buy_get' OR (minimum_subtotal IS NULL AND NOT once_per_order));
    `,
  },
  {
    // Short order numbers. Earlier orders keep theirs: Hyp, PayPal, the invoices and the e-mails have them.
    id: "024-order-numbers",
    sql: "CREATE SEQUENCE order_numbers START 1001;",
  },
  {
    // Figures of the ads (Meta) and of the visits (the shop on Wix), by day. `figures`: see
    // `lib/marketing/types.ts`. In marketing_visits, ad_id '' = every visit of that market.
    id: "025-marketing",
    sql: `
      CREATE TABLE marketing_ads (id text PRIMARY KEY, details jsonb NOT NULL);
      CREATE TABLE marketing_ad_days (
        ad_id text NOT NULL,
        day date NOT NULL,
        figures jsonb NOT NULL,
        PRIMARY KEY (day, ad_id)
      );
      CREATE TABLE marketing_visits (
        day date NOT NULL,
        market text NOT NULL CHECK (market IN ('IL', 'US', 'other')),
        ad_id text NOT NULL DEFAULT '',
        figures jsonb NOT NULL,
        PRIMARY KEY (day, market, ad_id)
      );
      CREATE TABLE marketing_sources (
        source text PRIMARY KEY CHECK (source IN ('ads', 'site')),
        first_day date NOT NULL,
        last_day date NOT NULL,
        read_at timestamptz NOT NULL,
        via text NOT NULL CHECK (via IN ('file', 'live')),
        failed_at timestamptz
      );
    `,
  },
  {
    // What each campaign is, and its pictures: Meta's own addresses stop working after a few days.
    id: "026-marketing-campaigns",
    sql: `
      CREATE TABLE marketing_campaigns (id text PRIMARY KEY, details jsonb NOT NULL);
      CREATE TABLE marketing_pictures (id text PRIMARY KEY, type text NOT NULL, data bytea NOT NULL);
    `,
  },
];
