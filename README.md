# Package Playground

A small full-stack app that uses my npm packages the way a real project would. Every package is installed from npm, so it tests exactly what users get: the install, the docs, the API and how it behaves in a real browser.

- **`apps/api`**: Express 5 + MongoDB, in plain JavaScript (ES modules)
- **`apps/web`**: Next.js (App Router) + Tailwind CSS, in plain JavaScript

The web app's server calls the API; the browser never does. The data is constant but dynamic: the same 312 demo customers on every seed, served and paged by the API from MongoDB.

## Packages in use

| Package | Where | What it exercises |
| :-- | :-- | :-- |
| [dynamic-table-pkg](https://www.npmjs.com/package/dynamic-table-pkg) | `/customers` | Pages loaded by the API with the page, size and sort in the URL; `rowKey: "_id"`; clickable rows (mouse and keyboard); the "Showing 1–25 of 312" summary; column alignment and classes; a custom empty state with "Clear filters" |
| [stripe-webhook-kit](https://www.npmjs.com/package/stripe-webhook-kit) | coming next | |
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

If the API's port is taken by another program, it stops with a clear message instead of starting.

## Tests

```bash
npm test
```

Runs the API tests (Node's built-in test runner, with an in-memory MongoDB): paging, sorting, search, filters, input checks, and that pages never repeat or skip a customer.

## Adding a package

1. `npm install <package> -w apps/api` (server packages) or `-w apps/web` (UI packages).
2. Use it in a real feature: API routes under `apps/api/src/<feature>/`, pages under `apps/web/src/app/<feature>/`.
3. Add it to the "Packages in use" table above, and to the list on the home page (`apps/web/src/app/page.jsx`).
4. Try it in the browser, and note anything that surprised you below. Open an issue on the package for real problems.

## What testing found

| Package | Finding | Status |
| :-- | :-- | :-- |
| dynamic-table-pkg 0.4.0 | On page 1 of 13 the pagination shows only `1 2 … 13`, and `…` can hide a single page | [Issue #31](https://github.com/HassanAarish/dynamic-table-pkg/issues/31) |
