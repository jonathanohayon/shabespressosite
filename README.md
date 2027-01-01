# Shabespresso

Online shop for the Shabespresso manual coffee machines, in French, English and
Hebrew. Customers pick a machine, choose pickup or home delivery, and pay on
Hyp's payment page inside the cart.

## How it is built

- Next.js 16 (App Router) with next-intl. Read `AGENTS.md` before writing code:
  this Next version differs from older ones.
- Products and prices: `lib/products.ts`. Pickup cities and delivery prices:
  `config/shipping.ts`. The server computes every amount from these two files.
- Payment: Hyp Pay (formerly YaadPay). Invoices: Yeshinvoice. Order e-mails: Resend.
- Database: Postgres, plain SQL through `pg`. Migrations are in
  `lib/db/migrations.ts` and run by themselves at start.
- Prices, sales, delivery fees, pickup cities and banner: the values in the code,
  until the admin saves others (`lib/catalog`). With the database down, pages show
  the values in the code and checkout is closed.
- Orders: `lib/orders`. An order is recorded before its payment link is given, and
  confirmed only by `lib/orders/confirm.ts`.
- A buyer who pays but never comes back to the site leaves an unconfirmed order.
  `lib/orders/unconfirmed.ts` e-mails the shop a list of them, once a day at most.
- Two e-mails can follow a purchase: how to use the machine (day 7) and a request for
  an opinion (day 21). Each is off until switched on in the admin settings; days are in
  `config/follow-ups.ts`, texts in `lib/email/follow-up-strings.ts`.

- Marketing figures (`/admin/marketing`): ads from Meta and visits from the Wix shop, stored
  by day (`lib/marketing`), with what each campaign says and shows. Its pictures are copied
  into the database: Meta's own addresses stop working after a few days. With their keys
  they are read again every hour; without them the owner loads a JSON file on the page
  (`MarketingFile` in `lib/marketing/types.ts`). The site starts with the figures of `data/marketing.enc`, encrypted (`lib/marketing/shipped.ts`). This
  repository is public: never commit a file of figures in clear, nor a picture of that page.

## Run it locally

```bash
npm ci
npm run dev        # http://localhost:3000
```

The pages work without any variable. Payment needs the variables below, in a
`.env.local` file, which git ignores.

> **Warning:** only PayPal has a sandbox mode in this code. With real keys, a local
> checkout takes a real payment and issues a real tax invoice.

## Checks

```bash
npm test            # unit tests; any network attempt fails the test
npm run test:db     # database tests, on a throwaway local Postgres
npx tsc --noEmit
NEXT_PUBLIC_BASE_URL=http://localhost:3000 npx next build
```

## Environment variables

| Name | Needed for | If missing |
|---|---|---|
| `HYP_TERMINAL`, `HYP_PASSP`, `HYP_KEY` | Payment | Checkout fails |
| `YESHINVOICE_SECRET_KEY`, `YESHINVOICE_USER_KEY` | Tax invoice | Payment works, no invoice is issued |
| `HYP_INVOICES` | `on`: Hyp issues the tax invoice of each card payment (its invoicing module must be active on the terminal), and Yeshinvoice only those of PayPal | Yeshinvoice issues them all |
| `RESEND_API_KEY` | Order e-mails | Payment works, no e-mail is sent |
| `EMAIL_FROM` | Sender of the e-mails | Falls back to Resend's test sender |
| `ORDER_COPY_EMAIL` | The shop's copy of each order, until an address is saved in the admin settings | The shop gets no copy, and no list of unconfirmed orders |
| `DELETE_UNPAID_CUSTOMERS` | `on` deletes the customer details of unpaid orders after 30 days, once the shop has been sent them in a list, and after 60 days in any case | Nothing is deleted |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_ENV` (`live`, or `sandbox` on your own computer only: Railway ignores it) | PayPal | PayPal is not offered |
| `NEXT_PUBLIC_BASE_URL` | Return links after payment, SEO links | Falls back to Railway's own domain |
| `EMAIL_ASSETS_BASE_URL` | Logo in e-mails | Falls back to the site address |
| `DATABASE_URL` | Checkout and admin | No payment link is given, admin sign-in is refused; the pages work |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_KEY` | Admin sign-in | Sign-in is closed, the shop works |
| `META_ADS_TOKEN`, `META_AD_ACCOUNT_ID` | Ads on the marketing page. A Meta system user's token with `ads_read` only | The figures loaded by hand stay |
| `WIX_API_KEY`, `WIX_SITE_ID` | Visits on the marketing page, while the shop is on Wix. The key needs to read Site Analytics only | The figures loaded by hand stay |
| `MARKETING_FILE_KEY` | Opening `data/marketing.enc`, the figures that the marketing page starts with | The page starts empty |
| `HYP_API_URL`, `YESHINVOICE_API_URL`, `YESHINVOICE_DOCUMENT_API_URL` | Pointing tests at a mock | The real services are used |

`HYP_PASSP` is the terminal's API password, not the password of the Hyp website.
`NEXT_PUBLIC_BASE_URL` is read at build time: redeploy after changing it.

## Admin sign-in

1. `node scripts/set-admin-password.mjs` asks for a password and prints the
   `ADMIN_PASSWORD_HASH` line. Needs Node 22.18 or later.
2. `openssl rand -base64 48` makes an `ADMIN_SESSION_KEY` (32 characters at least).
3. Set both, with `ADMIN_EMAIL`, on the server.

Signing out, or changing any of the three, ends every open session. Sign-in allows 5 tries per address
every 15 minutes. The address comes from `X-Real-IP`, which Railway always overwrites; check that
again if the domain ever goes behind Cloudflare's proxy. `ADMIN_FAKE=1 npm run dev` opens the admin locally with made-up
data, and does nothing in production.

`GET /api/health` answers `{"ok":true,"db":"up"}`, or `"down"`.

## Deployment

Railway builds and deploys the `main` branch automatically. Every merge to
`main` goes live, so open a pull request first.
