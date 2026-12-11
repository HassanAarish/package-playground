# Package Playground

A small full-stack app that uses my npm packages the way a real project would. Every package is installed from npm, so it tests exactly what users get: the install, the docs, the API and how it behaves in a real browser.

- **`apps/api`**: Express 5 + MongoDB, in plain JavaScript (ES modules)
- **`apps/web`**: Next.js (App Router) + Tailwind CSS, in plain JavaScript

The web app's server calls the API; the browser never does. The data is constant but dynamic: the same 312 demo customers on every seed, served and paged by the API from MongoDB.

## Packages in use

| Package | Where | What it exercises |
| :-- | :-- | :-- |
| [dynamic-table-pkg](https://www.npmjs.com/package/dynamic-table-pkg) | `/customers` | Pages loaded by the API with the page, size and sort in the URL; `rowKey: "_id"`; clickable rows (mouse and keyboard); the "Showing 1–25 of 312" summary; column alignment and classes; a custom empty state with "Clear filters" |
| [stripe-webhook-kit](https://www.npmjs.com/package/stripe-webhook-kit) | `/billing` | A subscription that only changes through signed Stripe webhooks: signature checks, exactly-once processing in MongoDB (`MongoStore`), duplicate and simultaneous deliveries, handlers safe to re-run. Stripe Checkout in test mode, and a webhook simulator that needs no Stripe account |
| [two-factor-kit](https://www.npmjs.com/package/two-factor-kit) | coming next | |

## Run it

Requires Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

- Web: http://localhost:3500
- API: http://localhost:4500 (for example http://localhost:4500/api/customers?page=2&sort=name)

With no database configured, the API starts an in-memory MongoDB and seeds the demo data on every start, so there's nothing to set up.

Sign in with the demo account: **demo@playground.test** / **playground-demo** (local test credentials, seeded on every start), or create your own.

### Keep data between runs

```bash
docker compose up -d                                       # MongoDB on port 27017
MONGO_URL=mongodb://127.0.0.1:27017/playground npm run dev
npm run seed                                               # put the demo data back at any time
```

### Settings

Copy `.env.example` to `.env` (in this folder) to change them: the API, the web app and `npm run seed` all read it. All are optional, and variables already set in your shell win.

| Variable | Default | Used by |
| :-- | :-- | :-- |
| `PORT` | `4500` | API port |
| `MONGO_URL` | empty: in-memory MongoDB | API |
| `API_URL` | `http://localhost:4500` | Web, to reach the API |
| `JWT_SECRET` | random on every start | API, to sign sign-in tokens (required in production) |
| `WEB_URL` | `http://localhost:3500` | API, where Stripe Checkout sends people back |
| `STRIPE_SECRET_KEY` | empty: Checkout off | API. A Stripe **test** key (`sk_test_…`) |
| `STRIPE_WEBHOOK_SECRET` | a local-only secret | API. The endpoint's signing secret (`whsec_…`) |

If the API's port is taken by another program, it stops with a clear message instead of starting.

## Stripe (stripe-webhook-kit)

The Billing page works in two ways:

- **Webhook simulator (no setup):** buttons that send Stripe-style events, signed with the endpoint's secret, to the real `POST /api/stripe/webhook` route: subscribe, a failed payment, a duplicate delivery, 10 simultaneous deliveries of one event, and cancel. Each result shows what stripe-webhook-kit answered (processed, skipped as a duplicate, or busy). Off in production.
- **Real Stripe Checkout (test mode):** put a test key in `.env`, then forward Stripe's webhooks to the API with the [Stripe CLI](https://docs.stripe.com/stripe-cli):

  ```bash
  stripe listen --forward-to localhost:4500/api/stripe/webhook
  # copy the whsec_… it prints into STRIPE_WEBHOOK_SECRET in .env, then restart npm run dev
  ```

  Pay with Stripe's test card `4242 4242 4242 4242`, any future date and any CVC.

## Tests

```bash
npm test
```

Runs the API tests (Node's built-in test runner, with an in-memory MongoDB):

- Customers: paging, sorting, search, filters, input checks, and that pages never repeat or skip a customer
- Accounts: sign-up and sign-in rules, and protected routes
- Billing: signed webhook deliveries through stripe-webhook-kit, wrong and missing signatures, duplicates, 10 simultaneous deliveries processed once, and the subscription's life cycle
- Settings: every environment variable, including blank values

## Adding a package

1. `npm install <package> -w apps/api` (server packages) or `-w apps/web` (UI packages).
2. Use it in a real feature: API routes under `apps/api/src/<feature>/`, pages under `apps/web/src/app/<feature>/`.
3. Add it to the "Packages in use" table above, and to the list on the home page (`apps/web/src/app/page.jsx`).
4. Try it in the browser, and note anything that surprised you below. Open an issue on the package for real problems.

## What testing found

| Package | Finding | Status |
| :-- | :-- | :-- |
| dynamic-table-pkg 0.4.0 | On page 1 of 13 the pagination shows only `1 2 … 13`, and `…` can hide a single page | [Issue #31](https://github.com/HassanAarish/dynamic-table-pkg/issues/31) |
| stripe-webhook-kit 0.1.0 | No problems found. Of 10 simultaneous deliveries of one event, 1 was processed, 8 were skipped as duplicates and 1 got 409 ("being processed"), as documented | Works as documented |
