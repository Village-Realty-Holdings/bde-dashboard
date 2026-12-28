# Next.js Framework Starter

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cloudflare/templates/tree/main/next-starter-template)

<!-- dash-content-start -->

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app). It's deployed on Cloudflare Workers as a [static website](https://developers.cloudflare.com/workers/static-assets/).

This template uses [OpenNext](https://opennext.js.org/) via the [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare), which works by taking the Next.js build output and transforming it, so that it can run in Cloudflare Workers.

<!-- dash-content-end -->

Outside of this repo, you can start a new project with this template using [C3](https://developers.cloudflare.com/pages/get-started/c3/) (the `create-cloudflare` CLI):

```bash
npm create cloudflare@latest -- --template=cloudflare/templates/next-starter-template
```

A live public deployment of this template is available at [https://next-starter-template.templates.workers.dev](https://next-starter-template.templates.workers.dev)

## Getting Started

First, run:

```bash
npm install
# or
yarn install
# or
pnpm install
# or
bun install
```

Then run the development server (using the package manager of your choice):

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Sign-in with Awayday ID

People sign in with the app's own Microsoft Entra registration, and Atlas decides who gets in. The app stores no users, roles or passwords. This follows the official [Awayday ID setup](https://github.com/Village-Realty-Holdings/awayday-react-ui/blob/main/packages/awayday-id/SETUP.md) for `@village-realty-holdings/awayday-id`, pinned to `0.0.31`.

| File | Purpose |
| --- | --- |
| `src/lib/access.ts` | The catalog. App slug `bde-dashboard` with one permission, `app:access`. Roles: `member` (`app:access`) and `admin`, the access admin (`app:access` plus `access:view`, `access:assignments:manage`, `access:roles:manage`). |
| `src/lib/awayday-id.ts` | `createAwaydayIdApp({ access, requiredPermission: "app:access" })` |
| `src/proxy.ts` | The gate in front of every page and API route. Signed-out pages redirect to `/sign-in`, signed-out `/api/*` calls get 401, and missing `app:access` gets 403. `/sign-in`, `/auth/start`, `/auth/callback` and sign-out stay reachable signed out; `_next/static`, `_next/image` and `favicon.ico` are excluded by the matcher. `/api/parity` is the one public path, guarded by its own shared secret (see BDE View). |
| `src/app/auth/start`, `src/app/auth/callback`, `src/app/api/awayday/id/sign-out` | One-line route re-exports |
| `src/app/sign-in/page.tsx` | The sign-in page, with a link to `/auth/start` |
| `.npmrc` | Atlas registry lines. The token is read from the environment, never written. |

### Install

The package comes from the private Atlas registry. `AWAYDAY_PACKAGES_TOKEN` is only for install and build: in Cloudflare Workers Builds it is a **build** variable, never a runtime secret.

```bash
export AWAYDAY_PACKAGES_TOKEN=<packages-token>
npm install @village-realty-holdings/awayday-id@0.0.31
```

### Configuration

Copy `.env.example` to `.env.local` for `next dev`, or to `.dev.vars` for `npm run preview` (workerd). Both are git-ignored. Never commit real values.

On the deployed Worker:
- **Committed in `wrangler.jsonc`:** `APP_ORIGIN`, `AWAYDAY_ID_ENVIRONMENT` and the `ENTRA_*` IDs (`vars`), and the `HYPERDRIVE` database binding. A deploy overwrites dashboard edits to these, and removes any other plain-text variables added in the dashboard (secrets persist).
- **Set by hand as Worker secrets** (`wrangler secret put` or the dashboard): `ATLAS_API_KEY`, `AWAYDAY_ID_SESSION_SECRET`, `ENTRA_CLIENT_SECRET`, `PARITY_SECRET`.
- **Workers Builds build variable only:** `AWAYDAY_PACKAGES_TOKEN`. Never a Worker variable or secret, and never in `wrangler.jsonc`.

| Variable | Kind | Value |
| --- | --- | --- |
| `ATLAS_API_KEY` | runtime secret | Atlas API key for the environment (dev keys start `atk_dev_`) |
| `AWAYDAY_ID_SESSION_SECRET` | runtime secret | `openssl rand -hex 32`, a different one per environment. Required in staging and production. In `dev` sign-in works without it, but sessions are then signed with keys derived from `ATLAS_API_KEY`, so anyone holding that key could forge one: set it on the deployed Worker anyway. Never derive it from the API key. |
| `AWAYDAY_ID_ENVIRONMENT` | Worker `vars` (committed): `dev` | The Atlas environment, matching the `atk_dev_` key. `next dev` is always `dev`. Use `staging` on staging; remove it (or set `production`) in production. |
| `APP_ORIGIN` | Worker `vars` (committed): `https://bde-dashboard.tech-dd8.workers.dev` | Public origin, no path; Entra redirects to `<APP_ORIGIN>/auth/callback`. Required outside `dev`. `next dev` doesn't see Worker vars: leave it empty in `.env` to use the request's origin (`http://localhost:3000`). For `npm run preview`, set `APP_ORIGIN=http://localhost:8787` in `.dev.vars`, or the sign-in redirect goes to the deployed Worker. |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | Worker `vars` in `wrangler.jsonc` (committed; not secrets) | From the single-tenant Entra app registration. `next dev` reads them from `.env`/`.env.local`; under `npm run preview`, `.dev.vars` overrides the committed values. |
| `ENTRA_CLIENT_SECRET` | runtime secret | Entra client secret |

In Entra, add a **Web** redirect URI per environment: `<app-origin>/auth/callback` (deployed: `https://bde-dashboard.tech-dd8.workers.dev/auth/callback`), plus `http://localhost:3000/auth/callback` for `next dev` (and `http://localhost:8787/auth/callback` to sign in under `npm run preview`). Request only `openid profile email`.

### First dev sign-in

1. An Atlas admin registers the `dev` environment under the app's **Settings → Access**, creates its dev API key, and chooses the first access admin.
2. Fill in `.env.local`, run `npm run dev`, and open `http://localhost:3000`. You are redirected to `/sign-in`.
3. Sign in with Microsoft. The first sign-in pushes the catalog to Atlas (`npm run awayday-id:push:dev` pushes it ahead of time). The chosen first admin gets the `admin` role.
4. Add other people by email on the environment's access page in Atlas. Someone without a role is refused and shown their Awayday ID.

### Checks

- Without credentials: `npm run lint`, `npx tsc --noEmit`, and `npx opennextjs-cloudflare build`, then `npm run preview`. Signed out, `/` should redirect to `/sign-in`, `/api/*` should answer 401, and `/sign-in` and static assets should load.
- With live Entra and Atlas (dev): a person with a role lands on the page they asked for; a person without a role is refused; sign-out returns to `/sign-in`, and the next page load asks to sign in again.

## BDE View

The BDE View moved here from the Neon Function `bdeview`. The page is now React components, ported line for line from the v1 page so it looks and behaves exactly the same. The v1 page is kept only as a test fixture; the app no longer serves it.

| Path | What |
| --- | --- |
| `src/app/(bde)/` | `GET /` (and `/index.html`): the React BDE View, in its own root layout. It reproduces v1's `<head>` and loads none of the app's Tailwind styles or fonts. |
| `public/bde-view/v1.css` | v1's three `<style>` blocks, verbatim and in document order. It is linked as a static file because importing it would let Next's CSS minifier rewrite rules and shift anti-aliasing. Never restyle it; `.gitattributes` and `.prettierignore` keep tools off it. |
| `src/components/bde/` | The page. `app.tsx` is the shell: filters, rep picker, time frames, tabs, drill dialog and data loading. `views/*.tsx` holds the seven tabs. `lib.tsx` has the shared formatters, drills and charts, and `store.ts` holds v1's `S` state, `render()` and the `bde:*` localStorage keys. Markup, class names, ids and `data-*` attributes are v1's. |
| `src/lib/bde/engine.ts`, `commission.ts` | TypeScript ports of v1's `window.BDE` and `window.COMM`, shared by the page and `/api/parity`. |
| `src/proxy.ts`, `src/lib/bde/csp.ts` | The Entra gate, plus, for `/`, a per-request nonce CSP: `script-src 'self' 'nonce-…'`. Otherwise the CSP has the same sources as v1: Google Fonts for styles and fonts, `connect-src 'self'`, `img-src 'self' data:`, plus `object-src 'none'` and `base-uri 'none'`. It also sets v1's `x-robots-tag: noindex` and `referrer-policy: no-referrer`. Development adds `'unsafe-eval'` and `font-src 'self'` for Next's error overlay. |
| `bde-view/tests/fixtures/v1-page.html` | **Test reference only, not deployed.** The v1 page byte for byte (md5 `60d569289b0544c5937c6b0d5861cd9d`). `engine_equivalence.mjs`, `react_parity.mjs` and the commission spec test compare against it. Never reformat it: `.gitattributes` (`-text`), `.prettierignore` and the ESLint ignores keep tools off it. |
| `src/app/api/data`, `src/app/api/comm` | The SQL from the Neon Function, verbatim (`src/lib/bde/sql.ts`), run in a read-only repeatable-read transaction with `pg` through the `HYPERDRIVE` binding (`wrangler.jsonc`), one client per call. The JSON text is returned unchanged. 20-minute in-memory cache; `?refresh=1` bypasses it. A database error answers 503 `{"error": "Could not reach the database (...). Try again in a minute."}`. `/api/comm` is pay data. The page sends `?k=`; it is ignored. |
| `src/app/api/parity`, `custom-worker.ts` | The daily self-check, at 14:35 UTC (`triggers.crons` in `wrangler.jsonc`). The scheduled handler POSTs `/api/parity` with the `x-parity-secret` header. That route skips Entra sign-in (`publicPaths`) and answers 403 without the secret. It writes one row to `bde_dashboard.parity_log`, at most once per 10 minutes. |
| `src/app/(app)/account/page.tsx` | Who is signed in, and **Sign out** (the BDE View page itself has no sign-out button, as in v1). |

Every other route keeps the Entra gate and requires `app:access`.

Database access goes through Cloudflare Hyperdrive (`HYPERDRIVE` binding, config `f0a947db9f9b4724bdb229b69e88c80c`) with `pg`, the driver Cloudflare recommends for Hyperdrive. Why not Prisma:
- The routes run raw SQL only, with no models.
- The payload is built inside Postgres and passed through as text, so an ORM adds nothing.

Hyperdrive query caching is disabled on that config, so the routes' 20-minute cache and `?refresh=1` are the only freshness control. (The payload and commission queries also call `now()`, which Hyperdrive never caches.) Keep it that way: a cached Hyperdrive config could serve `?refresh=1` a stale result.

Locally (`next dev`, `opennextjs-cloudflare preview`) the binding connects straight to the database instead of through Hyperdrive. `next.config.ts` sets `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` from `DATABASE_URL` in `.env`; for a preview, export that variable yourself.

### Variables

| Variable | Kind | Value |
| --- | --- | --- |
| `HYPERDRIVE` | binding (`wrangler.jsonc`) | The production database connection. Its credentials live in the Hyperdrive config, not in a Worker secret. It should use the least-privilege `bde_view` role (`v1/sql/04_read_only_role_template.sql`, kept outside the repo), with write access only to `parity_log`. |
| `DATABASE_URL` | local dev and tests only | Connection string for `next dev`, local previews and the tests. Not a Worker secret. |
| `PARITY_SECRET` | runtime secret | `openssl rand -hex 32`. Shared by the cron and `/api/parity`. |
| `BDEVIEW_ACCESS_KEY` | tests only | The old Neon site's access key, for the parity tests. Never a runtime variable. |
| `BDEVIEW_URL` | tests only, optional | The old Neon site. Defaults to `https://br-morning-union-b5yznxmz-bdeview.compute.c-7.us-east-2.aws.neon.tech/`. |

OpenNext copies values from `.env*` files into the build output (`.open-next/`). Build anything you deploy from a checkout without real `.env` files, as Workers Builds does, and set runtime secrets on the Worker.

### Tests

Run from the repo root.

| Test | Command | Needs |
| --- | --- | --- |
| v1 reference page md5 | `npm run test:bde` | nothing |
| TS engines = v1 page engines (every function, deep-compared) | `node bde-view/tests/engine_equivalence.mjs` | a captured `bde-view/tests/data/payload.json` and `comm.json` |
| Commission engine = spec example 6.12-B | `node v1/tests/commission_engine_spec_test.mjs bde-view/tests/fixtures/v1-page.html`, and `node v1/tests/commission_engine_spec_test_ts.mjs` for the TS port | the handoff package in `v1/` (local only: the fixture holds commission plan parameters) |
| React page = v1 page: DOM, text, pixels, drill dialogs, CSV bytes and shell interactions (the harness serves the v1 fixture at `<BASE>legacy` itself) | `cd bde-view/tests && BASE=http://localhost:3000/ STATE=new.auth.json node react_parity.mjs` (options: `REPS`, `FRAMES`, `TABS`, `QUICK=1`) | captured `data/payload.json` and `comm.json` (both pages are served from them), a signed-in session, `npx playwright install chromium` |
| APIs match the old site | `NEW=http://localhost:3000/ NEW_STATE=bde-view/tests/new.auth.json node bde-view/tests/api_parity.mjs` | `DATABASE_URL`, `BDEVIEW_ACCESS_KEY`, a signed-in session |
| What users see matches the old site (105 views) | `node bde-view/tests/capture_old.mjs`, then `NEW=http://localhost:3000/ NEW_STATE=bde-view/tests/new.auth.json node bde-view/tests/visual_parity.mjs` | as above, plus `npx playwright install chromium` |

- **Signed-in session:** run `node bde-view/tests/save_auth_state.mjs` and sign in yourself in the window that opens; it saves the session to `bde-view/tests/new.auth.json`.
- **Clean up after the parity tests:** delete `data/`, `out/` and `*.auth.json`. The captures hold deal and pay data, and the auth file holds a live session. All three are git-ignored.

## Deploying To Production

| Command                           | Action                                       |
| :-------------------------------- | :------------------------------------------- |
| `npm run build`                   | Build your production site                   |
| `npm run preview`                 | Preview your build locally, before deploying |
| `npm run build && npm run deploy` | Deploy your production site to Cloudflare    |
| `npm wrangler tail`               | View real-time logs for all Workers          |

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!
