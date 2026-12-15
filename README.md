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
| [realtime-notify-kit](https://www.npmjs.com/package/realtime-notify-kit) | the 🔔 bell, toasts, `/notifications` | Live notifications through Socket.IO, sent by real events (payments, failed payments, 2FA changes, backup-code sign-ins): every open tab gets them, they wait while you're away, and reading one updates your other tabs. Browsers connect with 5-minute socket tokens, and sockets of ended sessions are disconnected |
| [two-factor-kit](https://www.npmjs.com/package/two-factor-kit) | `/security`, `/login/2fa` | Optional 2FA for every account: QR-code setup confirmed with the first code, a two-step sign-in (the password gives a short-lived ticket in an httpOnly cookie, the code gives the session), codes that work once, backup codes (shown once, regenerated with an app code), a lockout after 5 wrong codes, and secrets encrypted in MongoDB (`MongoStore`) |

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
| `PUBLIC_API_URL` | `API_URL` | Web. Where **browsers** reach the API's notifications socket, if that differs from `API_URL` (for example in Docker) |
| `TWO_FACTOR_KEY` | random on every start (in-memory database only) | API. Encrypts 2FA secrets. Required with `MONGO_URL` and in production, so stored secrets stay readable after a restart. Create one with `npm run 2fa:key -w apps/api` |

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

## Two-factor authentication (two-factor-kit)

On the Security page, turn on 2FA, scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and others), and enter its first code. Save the backup codes it shows: they're only shown once. From then on, signing in asks for a code after the password.

- Each code works once; a reused code is refused.
- A backup code works instead of the app, once each.
- 5 wrong codes in a row lock the account for 15 minutes.
- New backup codes need a code from the app; turning 2FA off needs an app code or a backup code.
- Turning 2FA on or off signs out every other session of the account (for example someone who signed in with a stolen password); the browser making the change stays signed in.
- The ticket between the password and the code lasts 5 minutes and signs in only once. If it expires, or 2FA is turned off meanwhile, the code page sends you back to sign in with a short explanation.

## Live notifications (realtime-notify-kit)

Signed in, the header has a 🔔 with your unread count. Notifications arrive live, with a short toast, in every tab you have open:

- **Billing:** subscribed, payment received, payment failed, subscription canceled (try the webhook simulator)
- **Security:** two-factor authentication turned on or off, new backup codes, a sign-in with a backup code (with how many are left)
- **A test button** on the Notifications page

Close every tab, trigger something, and come back: it's waiting. Read one, and your other tabs update. The browser can't read the httpOnly session cookie, so the web app's server gets it a 5-minute socket token on every (re)connect.

## Tests

```bash
npm test                    # API tests
npm run test:e2e:install    # once: Playwright's Chromium (and its system libraries)
npm run test:e2e            # browser tests
```

**Browser tests** (Playwright, in `e2e/`) start their own API and a production build of the web app on ports 4700 and 3700, with an in-memory database, and go through every page like a user: one spec file per package. Your `.env` isn't used by them. On a failure, `npx playwright show-report` shows what happened, with a trace of each step. CI runs both suites on every push and pull request.

**API tests** (Node's built-in test runner, with an in-memory MongoDB):

- Customers: paging, sorting, search, filters, input checks, and that pages never repeat or skip a customer
- Accounts: sign-up and sign-in rules, and protected routes
- Billing: signed webhook deliveries through stripe-webhook-kit, wrong and missing signatures, duplicates, 10 simultaneous deliveries processed once, and the subscription's life cycle
- Two-factor authentication: setup, the two-step sign-in, tickets and sessions that can't be swapped, tickets that sign in once, codes that work once, backup codes, the lockout, other sessions ending when 2FA changes, a changed `TWO_FACTOR_KEY` (a clear 503, and 2FA stays on), new backup codes and turning it off
- Live notifications: who may connect, live delivery, notifications from billing and security events (and none twice for a duplicate webhook), sockets of ended sessions disconnected, and each user getting only their own
- Settings: every environment variable, including blank values

## Adding a package

1. `npm install <package> -w apps/api` (server packages) or `-w apps/web` (UI packages).
2. Use it in a real feature: API routes under `apps/api/src/<feature>/`, pages under `apps/web/src/app/<feature>/`.
3. Add it to the "Packages in use" table above, and to the list on the home page (`apps/web/src/app/page.jsx`).
4. Add a browser test, `e2e/<package>.spec.js`, that goes through the feature like a user.
5. Note anything that surprised you below. Open an issue on the package for real problems.

Dependabot groups my own packages, so a new release of one opens a pull request whose CI runs the whole app on it.

## What testing found

| Package | Finding | Status |
| :-- | :-- | :-- |
| dynamic-table-pkg 0.4.0 | On page 1 of 13 the pagination shows only `1 2 … 13`, and `…` can hide a single page ([issue #31](https://github.com/HassanAarish/dynamic-table-pkg/issues/31)) | Fixed in 0.4.1. The browser tests check the buttons on the first, a middle and the last page |
| two-factor-kit 0.1.0 | Works as documented: the walkthrough set up 2FA from the page's key, signed in with app and backup codes, and was locked after 5 wrong codes. Small packaging finding: `package.json` has `exports` but no `main`, so tools that don't read `exports` (and `require()` of the package's folder path) can't find it. Same in stripe-webhook-kit and realtime-notify-kit | `main` added in two-factor-kit 0.1.1, stripe-webhook-kit 0.1.1 and realtime-notify-kit 0.1.1 |
| realtime-notify-kit 0.1.0 | Works as documented: notifications arrived live in two tabs, read state synced, offline notifications waited, and the client reconnected with a fresh token after a session change | Works as documented |
| stripe-webhook-kit 0.1.0 | No problems found. Of 10 simultaneous deliveries of one event, 1 was processed, 8 were skipped as duplicates and 1 got 409 ("being processed"), as documented | Works as documented. 0.2.0 (in use here) also keeps slow handlers from running twice and limits the request size |
