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
- There is no database yet: an order exists only in Hyp, Yeshinvoice and the
  e-mails.

## Run it locally

```bash
npm ci
npm run dev        # http://localhost:3000
```

The pages work without any variable. Payment needs the variables below, in a
`.env.local` file, which git ignores.

> **Warning:** there is no sandbox mode in this code. With real keys, a local
> checkout takes a real payment and issues a real tax invoice.

## Checks

```bash
npm test            # unit tests; any network attempt fails the test
npx tsc --noEmit
NEXT_PUBLIC_BASE_URL=http://localhost:3000 npx next build
```

## Environment variables

| Name | Needed for | If missing |
|---|---|---|
| `HYP_TERMINAL`, `HYP_PASSP`, `HYP_KEY` | Payment | Checkout fails |
| `YESHINVOICE_SECRET_KEY`, `YESHINVOICE_USER_KEY` | Tax invoice | Payment works, no invoice is issued |
| `RESEND_API_KEY` | Order e-mails | Payment works, no e-mail is sent |
| `EMAIL_FROM` | Sender of the e-mails | Falls back to Resend's test sender |
| `ORDER_COPY_EMAIL` | The shop's copy of each order | The shop gets no copy |
| `NEXT_PUBLIC_BASE_URL` | Return links after payment, SEO links | Falls back to Railway's own domain |
| `EMAIL_ASSETS_BASE_URL` | Logo in e-mails | Falls back to the site address |
| `HYP_API_URL`, `YESHINVOICE_API_URL` | Pointing tests at a mock | The real services are used |

`HYP_PASSP` is the terminal's API password, not the password of the Hyp website.
`NEXT_PUBLIC_BASE_URL` is read at build time: redeploy after changing it.

## Deployment

Railway builds and deploys the `main` branch automatically. Every merge to
`main` goes live, so open a pull request first.
