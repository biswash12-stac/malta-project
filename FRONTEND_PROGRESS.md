# Frontend Progress

Last updated: 2026-11-28

Next.js 16 (App Router, TypeScript, Tailwind 4). Owned by the frontend developer. The backend developer normally only reads `frontend/` and records findings here. The integration work (Phases 1–6), the layout fixes and the UX round below are recorded exceptions, each done on the user's explicit request; the last two while the frontend developer was away. So is the `next.config.ts` logging fix of 2026-11-27, which the owner approved.

## Where We Are

**Latest (2026-11-29): V1 completion round 1** (owner-requested; uncommitted). Backend contract in `backend/API.md`.
- **Admin product edit:** an optional "Reason for the stock change" field appears only while the stock differs from what was loaded, and is sent only with a stock change (`changedProductFields`). A "Stock history" table (latest 20) sits under the form.
- **Password change:** `components/account/ChangePasswordForm.tsx` (labelled fields, the shared policy check, server errors on their fields) on `/account` and `/admin/settings`, replacing the settings placeholder (Q4).
- **Customers:** `/admin/user` lists users with search, role filter, pages and each user's latest orders; "Customers" added to the admin menu (Q6, read-only).
- **Storefront:** an unknown `?category=` now shows "Category not found" instead of every product (`matchUrlCategory`); the home page's category tiles use real categories (photo or initials, no invented counts) and hide if none load.
- **Evidence:** `npm test` 135/135, tsc, ESLint 0 errors on the source. `npm run lint` also scans the ignored `.next-harness-backup/` (an old `.next` copy) and reports thousands of problems there; the source alone has 0 errors and 17 warnings (`<img>` and unused variables, none in today's files). Not run: build, integration tests, browser checks.
- **Verification round (2026-11-29):** builds pass (backend `tsc`; frontend Turbopack, 29 pages, `.next` set aside and restored, 1,652 files). Real-backend integration **35/35** (auth 7, store 12, admin 12, new `v1-admin-account` 4), each file on its own fresh in-memory replica set (database `malta_it_<run>`, proven from the live connection; never `malta_dev`). `store` and `admin` were fixed to read the whole catalogue (the 200-product seed has few €20+ products) and to send `expectedStock`; no assertion was changed. **Real browser (headless Chrome, no mocks), 28/28:** home category tiles, unknown category, account and admin-settings password change (wrong current password: field error, still signed in), customers page, stock reason and history, no overflow at 360px. The harness (`it-backend.mts`, runners) lives in the scratchpad, not the repository.

**The store and admin pages use the real backend API, with these exceptions:**
- `/admin/user` is a placeholder (Q6).
- The profile-edit and password-change forms are unavailable, because the backend has no endpoints for them (Q3, Q4).

All of this work is uncommitted on `main` (on top of `007911a`), awaiting the frontend developer's review. Nothing is deployed.

- **Data:** products, categories, orders, accounts and admin data come from the API (`frontend/lib/api/client.ts`, `frontend/services/*.services.ts`). The browser's `localStorage` keeps only:
  - the cart (product snapshots; the backend reprices every order)
  - the wishlist (snapshots re-read from the API when it opens)
  - a non-secret `malta-session-hint` flag.

  No tokens or passwords are stored in the browser.
- **Login:**
  - Login uses the API: the session is held in httpOnly cookies set by the backend, restored with `GET /auth/me`, and refreshed once on a 401.
  - The 2FA code step, registration, logout, forgot password and the `/reset-password` page work.
  - The demo accounts are gone.
- **Orders:** checkout sends only `{ productId, qty }` and the delivery fields, with one `Idempotency-Key` per checkout. The backend sets prices, the €20 minimum, the delivery fee and stock; the frontend shows previews only.
- **Admin:**
  - Dashboard, orders (status path, delivery date, mark paid), categories, products, and image upload through the signed Cloudinary flow.
  - The admin layout hides admin pages from non-admins. The real protection is the backend, which checks the role on every admin route (a customer gets 403).
- **Phases:** Phases 1–6, the layout fixes and the UX round (2026-11-21) are implemented and were verified earlier. See Test Evidence below for which checks were re-run in the final read-only review, and which (build, integration, browser, whole-diff review) were completed only earlier or are still outstanding.
- **Open:**
  - client decisions (brand name, font, footer pages, made-up home content)
  - browser verification of the MVP repair and UI/UX phase (not run: the local stack was stopped for low memory)
  - a real Cloudinary upload, never tried
  - the frontend developer's review
  - commits.

**History (2026-11-13, before integration):** the pages and layouts were built in [PR #9](https://github.com/biswash12-stac/malta-project/pull/9) with no backend connection (`localStorage`, `data/products.ts` and offline demo accounts). CORS from `http://localhost:3000` was confirmed then, with credentials allowed. ESLint showed 0 errors and 24 warnings (now 13).

## Test Evidence (2026-11-21)

| Check | Result | How it was obtained | Limits |
| --- | --- | --- | --- |
All rows below were run on the final code of the **frontend quality review and stabilization** (2026-11-21, the latest phase), after its fixes. Earlier phases' results are recorded in their own sections.

| Check | Result | How it was obtained | Limits |
| --- | --- | --- | --- |
| Unit tests (`npm test`) | **79 of 79** pass | Local, Node's built-in runner | Node only, no DOM rendering. The integration suites are skipped without a backend |
| TypeScript | Clean | `npx tsc --noEmit --incremental false` (writes nothing) | — |
| ESLint | 0 errors, 13 warnings | `npm run lint`, with no harness stack serving | All existing: 10 × `<img>` instead of `next/image`, 3 × unused imports (`Navbar`, `Footer`, `WebsiteIntro` in `app/layout.tsx`). While a harness stack serves, `.next` is renamed aside and lint would scan that copy |
| Production build (Turbopack) | Passes, 28 pages | Through the isolated harness (backs up and restores `frontend/.next`; Google Fonts only, through the allow-list proxy) | — |
| Real-backend integration tests | **31 of 31** | Isolated harness: in-memory MongoDB replica set, no `.env`, email logged, no Cloudinary or Google. **Each test file on its own fresh backend** (store 12, admin 12, auth 7) | How to run them, and why one backend per file: `CLAUDE.md` → Testing |
| Browser regression (production build) | **47 of 47** workflow checks pass; **26 of 26** page and screen-size views with Tailwind applied, no horizontal overflow, no covered controls | Installed Chrome driven headless on the isolated stack, only `localhost` reachable. The workflow checks: customer flow 8 (including a placed cash-on-delivery order), admin flow 15, UX and navigation 16, review fixes 8. Network: only `localhost`; no JavaScript errors, console errors or failed loads. (This row first said "63 of 63": that wrongly added part of the 26 views to the 47 workflow checks. The run logs show 8 + 15 + 16 + 8 = 47) | No real Cloudinary upload. One run lost its DevTools monitor mid-way (a harness fault): its phone-width checks ran at desktop width and failed; they were re-run with the monitor connected and passed. The populated My Orders and admin order views were checked through the workflows, not as separate screenshots |
| Browser regression (`next dev`) | **47 of 47** workflow checks, **10 of 10** session and credential checks, **26 of 26** views (Tailwind applied, no horizontal overflow) | Local development run, 2026-11-21: see Local Development Run below | 4 views show a covered control, caused only by the Next.js development indicator (absent in production builds) |
| Whole-diff `/code-review` | Completed: 10 findings | Run against the complete uncommitted frontend diff | 7 fixed, 3 left with reasons (see Frontend Quality Review below) |

The harness scripts and evidence (logs, screenshots, layout results) are in a session scratchpad folder, not in the repository.

## Integration History (Phases 1–6)

**API foundation (Phase 1, 2026-11-18): done, uncommitted, awaiting review.**
- **Who wrote it:** the backend developer, on their own explicit request (an exception to the rule above). The frontend developer should review it before it's merged.
- **Built on:** `main` `007911a`. At the time, no page used it yet; Phases 2–6 below connected the store and admin pages to it, except those listed under Where We Are.
- **New files:**
  - `frontend/types/api.ts`: `ApiSuccess<T>`, `ApiErrorBody`, `ApiResponse<T>`, `Pagination` and `Paginated<T>`, matching `backend/src/utils/api-response.ts` and `pagination.ts`.
  - `frontend/lib/api/client.ts`: `apiFetch<T>(path, { method, body, headers, signal })` for browser code, plus the `ApiError` class.
    - It talks only to the `NEXT_PUBLIC_API_URL` origin, under `/api/v1`, with `credentials: "include"`. It returns `data` from a success response.
    - Backend errors keep their status, `code`, `message` and `details`. The client adds its own `NETWORK_ERROR` (status 0) and `INVALID_RESPONSE` codes.
    - An aborted request is rethrown as it is.
    - Paths that could leave the API origin or `/api/v1`, including encoded `..`, are refused before any request is sent.
    - Every failure is a rejected promise, never a sync throw, including invalid input such as a bad header value or a body JSON can't serialise.
    - A GET with a body is refused with a `TypeError` ("A GET request can't have a body"), not reported as `NETWORK_ERROR`.
  - `frontend/lib/api/server-request.ts`: server-side GETs that forward only the `access_token` cookie, and only a plain token value.
    - They never forward the refresh cookie.
    - They refuse redirects (`redirect: "error"`) and use `cache: "no-store"`.
    - They support GET only: a server request has no `Origin`, so forwarding the session on a write would bypass the backend's Origin check.
    - The file has no `import "server-only"`, on purpose: that import only resolves inside a Next.js build, so the tests couldn't load the file. `server.ts` keeps the restriction.
  - `frontend/lib/api/server.ts`: `serverApiGet<T>(path)` for Server Components. It marks the file `import "server-only"` and reads `await cookies()`. With `cacheComponents` on, a page that uses it must render inside `<Suspense>`.
  - `frontend/tests/api-client.test.ts`: 19 tests on Node's built-in runner, with no new dependencies. Run them with `npm test`.
  - `frontend/.env.example`: `NEXT_PUBLIC_API_URL=http://localhost:4000` (the origin only).
- **Edited:**
  - `frontend/package.json`: a `test` script.
  - `frontend/tsconfig.json`: `allowImportingTsExtensions`, so Node can run the `.ts` files directly.
  - `frontend/.gitignore`: `!.env.example`, so the example is tracked.
  - `.github/workflows/ci.yml`: a "Unit tests" step (`npm test`) in the frontend job, between Lint and Build. It uses the job's existing Node 22 setup.
- **Verified on 2026-11-18, on the final version** (on `main` `007911a`, uncommitted; SHA-1 prefixes `client.ts` `c1cd3b78dfd0`, `server-request.ts` `9dfffd1a20db`, `server.ts` `a2435f55f3c9`, `api-client.test.ts` `1d836c311977`, `types/api.ts` `352c7a99ba2c`):
  - `npm test`: 19 of 19 pass.
  - `npx tsc --noEmit`: exit 0.
  - `npm run lint`: 0 errors, 23 warnings, all in existing files.
  - `npm run build`: exit 0, all 27 pages generated, run with telemetry off.
  - The edited `ci.yml` parses as YAML, and the frontend job runs checkout, setup-node, `npm ci`, Lint, Unit tests, Build. It hasn't run on GitHub yet.
- **Earlier versions, same day** (superseded by the run above):
  - First version: 16 tests passed, and tsc, the full lint and the build passed.
  - Mutation checks on that version: removing the path check, the origin and prefix check, the cookie-name filter or the value check each failed the tests; the sources were then restored byte for byte.
  - After the first review, the body-read and redirect fixes were each shown failing first: 17 tests passed, and tsc and lint on the changed files passed. The build wasn't re-run then.
  - After the second review, the async-rejection and GET-with-body fixes were each shown failing first, and led to the final version above.
- **Not verified at the time:** a real request to the backend. The browser client has since been proven against the real backend (Phases 2–6, the integration tests and the browser checks). `server.ts` (`serverApiGet`) is **still unused** in 2026-11-21, so it hasn't run under Turbopack yet. Next ships `server-only` itself (`node_modules/next/dist/compiled/server-only`), but the first page that uses `server.ts` is what proves it.

**Authentication (Phase 2, 2026-11-18): done, uncommitted, awaiting review.**
- **Written by:** the backend developer on request, the same exception as Phase 1.
- **What works now, against the real API:**
  - Login, including the 2FA code step.
  - Registration: the backend logs the new account straight in.
  - Session restore on page load (`GET /auth/me`).
  - Refresh-on-401 in `apiFetch`: one shared refresh, then one retry.
  - Logout.
  - Forgot password: an email-only request.
  - A **new `/reset-password` page** for the backend's emailed link (`/reset-password?token=…`). Before this, that link led to a 404.
  - The admin settings 2FA switch: on or off with an emailed code.
- **Removed:**
  - the demo accounts and passwords (`DEMO_ACCOUNTS`, `malta-accounts` and `malta-user` in `localStorage`)
  - the demo credentials box on the login page
  - the unused `components/auth/LoginForm.tsx`.
- **Client rules:**
  - Refresh is skipped for auth routes, and for `refresh: false`.
  - Only a refresh answered with 401 or 403 ends the session (`onSessionExpired`). A refresh that hits a network error, 429 or 5xx keeps the user logged in and reports that error.
  - Logged-out visitors don't spend refreshes: a non-secret `malta-session-hint` flag in `localStorage` says whether this browser has logged in.
  - Logout rejects if the backend can't be reached, and the user then stays logged in. The httpOnly cookies can only be cleared by the backend.
  - `apiErrorMessage` shows the first validation message ("Password: This password is too common"), or the backend's message.
- **Files:**
  - `types/auth.ts` (rewritten to the backend shape)
  - `services/auth.services.ts` (rewritten on `apiFetch`)
  - `context/AuthContext.tsx` (rewritten)
  - `lib/api/client.ts` (refresh, `apiErrorMessage`, `refresh` option)
  - pages: `app/(auth)/login`, `register`, `forgot-password`, the new `reset-password`, `app/(store)/account`, `app/admin/layout.tsx`, `app/admin/settings`, and `app/(store)/checkout` (name prefill only)
  - tests: `tests/api-client.test.ts`, `tests/helpers/browser-fetch.ts`, `tests/integration/auth.integration.test.ts`.
- **Verified on 2026-11-18, final version:**
  - `npm test`: 33 of 33 pass. The integration suite is skipped without a backend.
  - **Real backend** (`tests/integration/auth.integration.test.ts`): 7 of 7 pass. They ran against the real backend code on an in-memory MongoDB, with email logged instead of sent; no Atlas, Gmail or Cloudinary. They cover:
    - register, `/auth/me` and logout (both cookies cleared)
    - a wrong password
    - the common-password message
    - an expired access cookie refreshed transparently, with the refresh cookie rotated
    - an admin getting stats, and a customer getting 403
    - 2FA turned on with an emailed code, then a login with a second code
    - password reset through the emailed link: the link works once, and old sessions end.
  - The integration tests drive the frontend's own `client.ts` and `auth.services.ts` through a cookie-keeping `fetch` that adds `Origin`. They are **not browser tests**: no page was clicked through.
  - `npx tsc --noEmit`: exit 0. `npm run lint`: 0 errors, 22 warnings. `npm run build`: exit 0, all 28 pages, including `/reset-password`.
- **Review:** `/code-review` found 9 items.
  - Fixed, with tests where code: a failed refresh logged users out; logged-out visits spent refreshes; logout wasn't awaited before redirecting; a failed logout looked successful; the 2FA switch reported a saved change as an error; register redirected during render.
  - Open: the duplicated 6-digit code input (minor), and the profile form (decision Q3).
- **Known limits:**
  - Profile editing isn't available: there's no backend endpoint (decision Q3). `updateProfile` returns false, and the account and settings pages say so. Phone and address are no longer pre-filled at checkout.
  - Password change while logged in isn't available (decision Q4). Settings already says so.
  - The backend sends at most one 2FA code a minute, and none for 15 minutes after 5 wrong guesses, without saying so. The login code screen tells the user to use the latest code or wait a minute. This 60-second wait isn't in `backend/API.md` yet.
  - Google sign-in isn't wired: decision pending, and no client ID.

**Catalogue, cart, checkout, orders and admin (Phases 3–6, 2026-11-18/19): done, uncommitted, awaiting review.**
- **Written by:** the backend developer on request, the same exception as Phases 1 and 2.
- **Decisions applied (client, 2026-11-18):**
  - The sort menu and price slider are hidden until the backend supports them (Q1).
  - `/offers` waits for the proposed backend filter `GET /products?onSale=true` (Q2). It shows "Offers are coming soon" instead of made-up deals. The proposal is in `backend/PROGRESS.md`.
  - "Preferred delivery time" is optional and is sent inside `delivery.note` together with the instructions ("Preferred time: …" on its own line). Nothing is overwritten or truncated, and their combined length is checked against the 500-character limit (Q11).
  - The wishlist stays in the browser as small snapshots. Each product is re-read from the API when the wishlist opens, products that no longer exist are marked "No longer available", and stored prices are never used to sell. Syncing the wishlist to the account is a possible future enhancement.
  - Free-text badges were removed (Q5). An offer still shows through its crossed-out price.
- **What works now, against the real API:**
  - **Catalogue** (`components/catalog/ProductCatalog.tsx`, used by both `/products` and `/categories`):
    - search, the category filter and pagination run on the server
    - EUR prices from cents
    - loading, error and empty states
    - `?category=`, `?name=` and the navbar's `?search=` are read from the URL.
    - `/categories` was a near copy of `/products` and now reuses the catalogue.
  - **Product detail** `/products/<slug>`. The folder is still `[id]`, but it holds the slug. It shows:
    - the offer price with the regular price crossed out, and the 30-day lowest price (EU Omnibus)
    - stock as a level ("In stock", "Only a few left", "Out of stock"), not a number (Q7 still open)
    - related products from the same category.
  - **Home "Featured Products":** `GET /products?featured=true`.
  - **Navbar search:** live search on the API.
  - **Cart** (`lib/shop-storage.ts`):
    - string product ids; carts from the old demo, with numeric ids, are dropped
    - at most 99 per item and 50 items, as the backend allows
    - re-adding a product refreshes its snapshot and respects stock
    - a preview of the €20 minimum and of the €5 delivery fee below €30 (free from €30) (`lib/delivery.ts`). It's a preview only: the backend's order response is what counts.
  - **Checkout** (`lib/checkout.ts`):
    - login required; guests return to checkout through a safe `?next=`
    - the order sends only `{ productId, qty }` and the strict delivery fields: no prices, email or payment fields
    - **one `Idempotency-Key` per checkout, kept through edits until an order is placed.** A retry or double click places one order. A lost answer followed by an edit gets the backend's 422, which becomes "check My Orders", never a second cash-on-delivery order.
    - `ITEMS_UNAVAILABLE` offers "update my cart to what's available"; `MINIMUM_ORDER_NOT_MET` shows the backend's figures.
    - The confirmation page reads the order from `GET /orders/:id`.
  - **My Orders:**
    - `GET /orders/mine`, paginated
    - details load when a card is opened: items, delivery, note, and the status timeline from `statusHistory`
    - the status filter was removed, because the backend has none.
  - **Admin dashboard:** `/admin/stats`, recent orders, per-status counts and the product total. The "sample data" banner is gone.
  - **Admin orders:**
    - server-side filters: status, a Malta calendar day (`maltaDayRange`, +01:00/+02:00), and an exact order number or phone
    - the status choices are exactly the backend's allowed next steps (`nextStatuses`, which a test checks against the backend's own `canTransition`)
    - cancelling asks for confirmation, because it returns the stock
    - the delivery date can be set or cleared
    - "Mark as paid" appears only for delivered and unpaid orders, asks for confirmation and can't be undone
    - one change at a time
    - the history shows who made each change, and the note.
  - **Admin categories:** list, create, rename, hide or show, and the soft delete. Nepali category names aren't stored by the backend (Q5).
  - **Admin products:**
    - server-side search, category and visibility filters
    - create and edit with euro inputs turned into cents (`eurosToCents` refuses anything with more than 2 decimals rather than rounding)
    - the offer price must be lower; unit, shop rating, featured and visible
    - edits send only changed fields
    - hide or show, and the soft delete.
    - The delete dialogs no longer say "cannot be undone", because a delete only hides.
  - **Image upload** (`lib/upload.ts`):
    - a signed direct upload to Cloudinary, as `backend/API.md` describes
    - the file's type and size are checked against the signature
    - the file is posted only to `https://api.cloudinary.com`, without cookies
    - up to 10 images, with the first as the main image.
- **Removed (unused demo stores):** `data/products.ts`, `lib/product-storage.ts`, `lib/category-storage.ts`, `lib/order-storage.ts` and `hooks/useProducts.ts`. They're tracked by git, so `git restore` brings them back.
- **Verified on 2026-11-19, final version:**
  - `npm test`: 61 of 61. They cover the cart and wishlist storage, the delivery preview, the checkout body and idempotency, the status rules against the backend's own `canTransition`, Malta day ranges, euro parsing, the upload flow (with a mocked Cloudinary), the safe `next`, and the API client.
  - **Real backend, 29 of 29 integration tests.** They ran against the real backend code on an in-memory MongoDB, with email logged instead of sent; no Atlas, Gmail or Cloudinary.
    - **auth (7):** as listed in Phase 2.
    - **store (11):** the catalogue shape, search, the category filter, product detail and 404, below €20 refused, €20–30 with €5 delivery, €30 and up free, the note format, idempotency (a refused attempt doesn't bind the key, a retry gives the same order, an edit is refused), the 409 for too little stock with what's left, My Orders and the timeline, and another customer getting 404.
    - **admin (11):** the whole status path, a refused jump, delivery dates, paid only after delivery and only once, a cancel returning stock, the filters, stats, a customer getting 403, category and product management, and the upload signature returning 503 without Cloudinary.
  - `npx tsc --noEmit`: exit 0. `npm run lint`: 0 errors, 13 warnings. `npm run build`: exit 0, all 28 pages, telemetry off.
  - These are **not browser tests.** The integration tests drive the frontend's services and helpers through a cookie-keeping `fetch`; no page was clicked through in a browser.
- **Review:** `/code-review` found 10 items.
  - **Fixed:** the idempotency key could allow a duplicate order after a lost answer and an edit; re-adding to the cart kept a stale price and ignored stock; the empty cart flashed after ordering; "Create Account" dropped `?next=`; an upload undid image changes made during it; admin status changes could overlap; the wishlist refetched on every change; the query-string builder was duplicated.
  - **Kept on purpose:** `lib/api/server.ts` is unused for now, because server-side reads were a Phase 1 requirement. The admin rows still update in place before the reload.
- **Known limits:**
  - **Image upload hasn't been tried end to end:** it needs the real Cloudinary account. Only the mocked unit tests and the 503 path have run.
  - The `next/image` lint warnings stay: Cloudinary images use `<img>` until `images.remotePatterns` is added to `next.config.ts`.
  - The admin users page (Q6) and the change-password form (Q4) are unchanged placeholders.
  - A-04 (backend; described under Still To Do → Blocked): the admin page sends one change at a time and asks for confirmation, but the real fix is in the backend.

## Browser Verification and UX (2026-11-21)

**Browser verification and layout fixes (2026-11-21): uncommitted, awaiting the frontend developer's review.**
- **How it was run:** an isolated local stack (in-memory MongoDB replica set, real backend code, no `.env`, email logged, no Cloudinary or Google), the normal Turbopack build, and the installed Chrome driven headless over DevTools. The browser could reach only `localhost`. The build's only outside traffic was Google Fonts (approved), through an allow-list proxy.
- **Functional, all passed:** register, login and logout; admin 2FA; session restore; catalogue, search, category filter and product page; cart, the €20 minimum and the €5/free delivery preview; a cash-on-delivery order; My Orders and its timeline; the admin dashboard, order filters, status path, delivery date and mark paid; creating, editing and hiding categories and products; a customer refused on admin pages (redirect) and routes (403). Cookies are HttpOnly and unreadable from JavaScript; CORS allows only `http://localhost:3000`; `?next=` redirects stay on the site.
- **Fixed in this round:**
  - **Admin page padding.** Orders, Products, Categories, the add/edit forms and Settings had 0 px side padding on phones, and most sat flush against the top bar. The Products page had lost its padding in the Phase 6 rewrite. Padding now lives once on `<main>` in `app/admin/layout.tsx` (`px-4 py-6 sm:px-6 lg:px-8 lg:py-8`), and the pages set none. Measured after: 16 px sides and 24 px top on phones, 32 px and 32 px on desktop, on every admin page; desktop side spacing is unchanged. The dashboard's `min-h-screen` wrapper and the settings page's `pb-10` were removed, so there's no extra scroll or doubled bottom gap.
  - **Catalogue overflow.** `/products` and `/categories` were 1785 px wide at a 1440 px window: the category-chip row widened the `1fr` grid column. The column is now `minmax(0,1fr)` with `min-w-0` (`components/catalog/ProductCatalog.tsx`). Measured after: no horizontal scroll at 1440, 1024 or 390 px. The chips scroll inside their own row, so every category is still reachable; the last chip still filters, and pagination still reaches page 13.
- **Found during this check** (the first, fifth and sixth items below were later **fixed in the UX round**; the rest are still open):
  - **No mobile navigation** (fixed in the UX round). Below `md` the header links were hidden (`hidden md:flex`) and there was no menu button, so Home, Shop, Categories, Offers and My Orders couldn't be reached from the header on phones. The header was also cramped (logo against search; "My Account" wrapped).
  - **Font.** `layout.tsx` loads Geist, but `app/globals.css` sets `body { font-family: Arial }` (both unchanged from the starter template), so every page renders in Arial and the Geist download is unused. Either apply Geist (a visual change to every page) or remove the import.
  - **Brand name.** "Bazaar" is used in the shop header and the page title and description; "Malta." in the login, register and password pages, the footer, the admin sidebar and the copyright. No document names the store, so it's a client decision.
  - **Footer links** to 8 pages that don't exist (`/about`, `/contact`, `/faq`, `/terms`, `/privacy`, `/returns`, `/orders/track`, `/account/settings`); each 404s on prefetch.
  - **Mobile hero carousel** (fixed in the UX round): the previous-slide arrow covered the headline (`HeroSlider.tsx`). The next slide still peeks in on purpose, as a swipe hint.
  - **Pager** (fixed in the UX round): it showed all 13 page numbers, so it wrapped to 5 rows on a phone.
  - Customers have no 2FA switch (admin settings only); confirm with the client whether that's intended.
- **Not verified:** a real Cloudinary upload; the populated My Orders and admin order views in the styled build (no order was placed there; they were checked functionally in an unstyled build).

**UX improvements (2026-11-21): uncommitted, awaiting the frontend developer's review.**
- **Done by:** the backend developer, with the user's explicit authorization while the frontend developer is away. Same visual style, no new features, no API or business-rule changes.
- **Changes:**
  - **Mobile navigation** (`components/layout/Navbar.tsx`): below `md`, a menu button opens the same five links in a panel under the black header, styled like the desktop links. `aria-expanded` and `aria-controls` are set; focus moves to the first link; Escape closes it and returns focus to the button; any route change or widening to desktop closes it; opening search closes it.
  - **Mobile header:** tighter padding and gaps, a fixed gap after the logo, and "My Account" as an icon on phones (it keeps its accessible name). Measured at 390 px: everything fits on one line, no overflow.
  - **Hero carousel** (`components/layout/HeroSlider.tsx`):
    - The arrows are desktop-only; they covered the headline on phones, where slides are swiped.
    - The phone image is 130 px, so the headline isn't squeezed.
    - The dots have 24 px-tall tap areas with the same 8 px look.
    - Autoplay pauses for a mouse hover or keyboard focus (WCAG 2.2.2) and is off under reduced motion.
    - After a swipe the dots and autoplay follow the slide shown (`scrollend`, with a scroll fallback for browsers without it).
  - **Pagination** (`components/catalog/ProductCatalog.tsx`, new `lib/pagination.ts`): first, last, current and neighbours with "…" (at most 7 numbers), so it's one line on a phone (5 rows before). Arrow icons replace the words on phones. Page buttons are named "Page N", and "Page X of Y" is announced. Changing page scrolls back to the results (instantly under reduced motion). Server-side paging is unchanged.
  - **Keyboard focus** (`app/globals.css`): one brand-green `:focus-visible` ring for links, buttons, selects, checkboxes, radios and `tabindex` elements, in the base layer, so components with their own focus style keep it.
  - **Admin drawer** (`app/admin/layout.tsx`): when closed on phones it's also invisible, so its links leave the Tab order (before, every drawer link could be tabbed to off-screen). The open button has `aria-expanded` and `aria-controls`. Escape, the overlay and the close button return focus to the open button.
  - **Cart** (`app/(store)/cart/page.tsx`): "Clear Cart" asks first ("Remove all N items from your cart?"), the same confirm pattern the admin pages use.
  - **Register** (`app/(auth)/register/page.tsx`): the password hint is linked to the field (`aria-describedby`). "Passwords do not match." appears under Confirm Password as soon as the two differ (with `aria-invalid`), instead of only after submitting.
- **Checks** (see also Test Evidence above):
  - 64 unit tests pass, including 3 new pagination tests written test-first; tsc and lint pass (0 errors, 13 existing warnings); the Turbopack build passed through the harness. The final read-only review re-ran the tests, tsc and lint, but not the build or the browser checks.
  - `/code-review` found 8 issues, and all were fixed. Among them: a JSX comment that broke the catalogue build; autoplay stopping for good after a tap on phones; no `scrollend` on some Safari versions; focus lost on Escape in the admin drawer; and the menu staying open after navigating by the logo or cart.
  - Browser check on the isolated stack: 26 page and viewport views with no horizontal overflow and no covered controls; real taps on phones; the menu, carousel, pager, cart confirmation, register messages, admin drawer and focus ring each verified; only `localhost` contacted; no JavaScript errors.
- **Left open on purpose:** a custom 404 page (a client decision: Still To Do → Blocked), the remaining small tap targets, the admin logout `window.alert`, and contrast measurement (Still To Do → Deferred).

## MVP Integration Completion (2026-11-21)

**Uncommitted, awaiting the frontend developer's review.** Done by the backend developer at the user's request (the frontend developer is away). No backend change, no new feature, no contract change.

- **Capability check, from source** (backend routes in `backend/src/modules/*/*.routes.ts`, compared with the frontend services and the pages that call them):
  - **Integrated and used by the UI:** every MVP route. That covers auth (register, login, 2FA validate, me, refresh, logout, forgot and reset password, the 2FA switch); categories and products (public and admin); orders (create, mine, detail); admin orders (list, detail, status with its optional note, delivery date, payment); stats; the upload signature.
  - **Not integrated:** `POST /auth/google` (client decision, and it needs a real Google client ID: blocked). Not wired: the customer 2FA switch (product decision) and the proposed `onSale` filter (the backend doesn't have it).
  - **Contract details** (query parameters, error codes) are already handled: `ITEMS_UNAVAILABLE`, `MINIMUM_ORDER_NOT_MET` and `IDEMPOTENCY_KEY_REUSED` at checkout; the status note; `estimatedDeliveryDate` in My Orders; pagination in My Orders, admin orders and admin products.
- **Task 1: category lists no longer stop at 50.**
  - The problem: `GET /categories` and `GET /admin/categories` return at most 50 per page, and the frontend read only page 1. Past 50 categories, the catalogue chips, the product-form category select and the admin list would have silently dropped the rest.
  - The fix: new `collectAllPages` in `lib/pagination.ts` reads every page in order, capped at 20 pages (1,000 items). A failed page fails the whole list rather than returning part of it. `listCategories` and `listAdminCategories` (`services/catalog.services.ts`, `services/admin.services.ts`) use it.
  - Tests: 4 unit tests, written first. Two real-backend tests force pages of 5 and 4 and compare the result with the full list; the admin one also checks that hidden categories are listed.
- **Task 2: back to the right page after login or session expiry.**
  - The problem: the admin guard and the admin settings page sent to a bare `/login`, and login always sent admins to `/admin`, so an expired session lost the page (and its filters). The account page lost it too.
  - The fix: new `loginPath(returnTo)` and `postLoginPath(role, search)` in `lib/navigation.ts`, built on the existing `safeNextPath`.
    - Admins return only to an `/admin…` page; customers never to one.
    - Unsafe or off-site values are dropped, and there are no login loops.
    - Used in `app/(auth)/login`, `app/(auth)/register`, `app/admin/layout.tsx`, `app/admin/settings` and `app/(store)/account`.
    - An explicit logout still goes to plain `/login`.
  - Tests: 3 unit tests, written first.
- **Task 3: integration-test instructions.** The header of `tests/integration/auth.integration.test.ts` now gives a command that works on Node 22, the isolation requirements (replica set, no `.env`, logged email, no Cloudinary or Google), and the rule of one fresh backend per test file. The launcher itself is still outside the repository.
- **Task 4: real-backend verification.** 31 of 31 integration tests pass on the final code, each file on its own fresh isolated backend (store 12, admin 12, auth 7).
- **Task 5: build and browser verification.** The Turbopack production build passes on the final code. 11 browser checks on the isolated stack pass:
  - a logged-out admin page and its filter survive the login
  - an expired session on an admin page (cookies cleared) leads back there after logging in again
  - an admin given a store `next` lands on `/admin`
  - the account page round trip works
  - a customer given an admin `next`, or opening `/admin`, lands on the store with no login loop
  - the product form lists all 14 categories, and the catalogue shows 15 chips (All plus 14).

  Only `localhost` was contacted, with no JavaScript errors; the only 401s were the simulated expired sessions.
- **Also changed:** comments in `app/admin/categories/page.tsx` and `app/admin/categories/[id]/edit/page.tsx` (they said "at most 50").
- **For the security audit (observations, nothing changed):**
  - The admin categories page makes one `GET /admin/products?category=…&limit=1` request per category to count products, so many categories means many requests against the 300-per-minute API limit. That's a performance and reliability point; a count from the backend would be the real fix.
  - After a session expires, the non-secret `malta-session-hint` flag makes the client try one refresh (a 401), as designed.

## Lighthouse, Gitleaks and Layout Fixes (2026-11-22, latest)

**Uncommitted, user-authorized.** Measured on a production build (`next build`, then `next start`) against the local backend on `malta_dev`, with Lighthouse 13 on its mobile profile and default throttling. `.next` was backed up first and restored afterwards; every checksum matched.

- **Git safety:**
  - `frontend/.gitignore` now ignores `/.next-harness-backup/`, the browser-test harness's copy of `.next`, which holds generated preview and server-action keys.
  - Gitleaks: the history is clean. The working tree has 6 findings, all the synthetic integration-test password (`tests/integration/*` and its copy in `PATCHES/phase0-baseline.diff`).
- **Carousel dots** (`HeroSlider.tsx`, `ClientTestimonials.tsx`):
  - Each dot is a 44×44 button around the same small dot, in a labelled group, with `aria-current` on the selected one.
  - With reduced motion, the dots don't animate and a dot jumps instead of scrolling.
  - The testimonials also skip their entrance and hover animations.
- **Layout shift:** the footer no longer jumps when content arrives. The catalogue's Suspense fallback (`ProductCatalogFallback`) and the order pages' session spinners now take the page's full height.
  - `/products`: 0.927 → 0.001
  - `/orders/[id]`: 0.202 → 0.001
  - `/orders`: 0.067 → 0.001
- **Contrast and headings:**
  - The order page's two links to `/orders` use `bg-emerald-700`. White text on `emerald-500` was 2.47:1.
  - The order number on the My Orders cards is now an `h2`. It was an `h3` with no `h2` above it.
- **The 401 on `GET /auth/me` is expected, not a defect.** It's a logged-out visitor's session check:
  - `AuthProvider` (root layout, mounted once) makes the call, without a refresh when there is no `malta-session-hint`.
  - The backend's `requireAuth` answers 401 when there's no `access_token` cookie.
  - Production makes one call. `next dev` makes two, because React Strict Mode runs effects twice.
  - Logged in, the call returns 200 and the console is clean.
  - Browsers log every 4xx, so it still shows in Lighthouse's Best Practices.
- **Results after the fixes:**

  | Route | Perf / A11y / BP / SEO | LCP | CLS | Note |
  | --- | --- | --- | --- | --- |
  | `/` | 83 / 96 / 96 / 100 | 4.1 s | 0.01 | |
  | `/products` | 85 / 96 / 96 / 100 | 3.4 s | 0.001 | performance 61 before |
  | `/categories` | 87 / 96 / 96 / 100 | | | |
  | `/orders` | 92 / 96 / 100 / 100 | 2.9 s | | |
  | `/orders/[id]` | 87 / 96 / 100 / 100 | 3.3 s | | performance 77 before |

  INP needs real interaction, so it wasn't measured.
- **Open:**
  - **The home page's LCP comes from the first-visit intro overlay** (`BazaarInto.tsx`). On a throttled phone, no shop content is visible for about 5 seconds, and after hydration the intro restarts from blank. That's a design decision for the owner and the frontend developer, so it is unchanged.
  - **The footer's Twitter, Instagram and YouTube icons** are too close together (a 23 px safe area) and link to `#`. They belong to the footer-links client decision.
  - **Test data left in `malta_dev`:** the logged-in runs used one synthetic account (`lighthouse-…@example.test`) and one order, NG-20261122-0019. The order was cancelled afterwards and its stock returned (20 → 20).
  - **Checks after the changes:** frontend 96 of 96, tsc, and lint (0 errors, 14 warnings). Not run: the integration tests and a full browser regression.

## Order Page, Editing and Cancellation (2026-11-22)

**Uncommitted, awaiting the frontend developer's review.**
- **New route `/orders/[id]`** (`components/order/OrderTracking.tsx`). The My Orders cards now link to it ("View order") instead of opening an inline panel; that panel's information all moved here.
- **Layout:**
  - **Dark header:** a back link, the order number, the placed date and a status badge.
  - **Status card:** a large status and its description, the estimated delivery date only when the shop set one, and a progress stepper (`components/order/OrderProgress.tsx`). The stepper is horizontal on wider screens and vertical on phones, uses only the backend's statuses, and takes its times from the history. A cancelled order shows the steps it reached, then Cancelled.
  - **Change window:** while the order can be changed, a banner shows "until 07:33 · N minutes left" (`editableUntil` from the API; clock in `lib/use-now.ts`, 30-second updates, no animation) with **Edit items** and **Cancel order**. Otherwise a short explanation of why it can't be changed.
  - **Items:** a placeholder tile (orders carry no images), name, unit, price each, quantity and line total.
  - **Summary:** subtotal, delivery, a large total, cash on delivery and the payment status.
  - **Delivery details**, with **Correct** while editable.
- **Editing:**
  - Quantity steppers, remove with undo, and a labelled preview of the new amounts.
  - The €20 minimum hint, and "cancel instead" when everything is removed.
  - The delivery form: phone, address, locality.
  - Each save shows the order the backend returns.
  - Refusals get clear messages (`lib/order-edit.ts`, `orderChangeErrorMessage`). If the order is no longer changeable, the page reloads to show why.
- **Cancel:** a native `<dialog>` (`components/order/CancelOrderDialog.tsx`). Focus starts on "Keep order", Escape closes it, and focus returns to the button.
- **Also:** loading skeleton (`motion-safe`), a not-found state (another customer's order), and a retry on errors.
- **Verified:**
  - 7 unit tests (96 of 96 in total), tsc and lint.
  - **41 end-to-end browser checks** on `malta_dev`:
    - sections and progress
    - editing items with stock checked through the API
    - the minimum guard
    - correcting delivery details, plus validation
    - the dialog with the keyboard, then cancelling with stock returned once
    - an expired order
    - the shop confirming mid-edit
    - packed, out for delivery and delivered
    - another customer
    - no mobile overflow, and 0 contrast failures on mobile.
- **Note:** after client-side navigation, Next.js 16 keeps the previous page mounted but hidden. Checked: the accessibility tree has a single `<h1>`.

## Profile Editing and the Switch to `malta_dev` (2026-11-22)

**Uncommitted, awaiting the frontend developer's review.**
- **Local API address:** `frontend/.env.local` (ignored by Git) sets `NEXT_PUBLIC_API_URL=http://localhost:4000`, the backend's `npm run dev:local` on the persistent `malta_dev` (`documentV1/architecture.md` §10). Verified: the site calls only `localhost:4000`.
- **Profile editing (client decision: name only):**
  - `updateProfile` in `services/auth.services.ts` sends only `{ username }` to `PATCH /auth/me`.
  - `AuthContext.updateProfile(username)` saves it and updates the signed-in user. It replaces the old placeholder, which always returned `false`.
  - `lib/profile.ts` holds `profileNameError`, the same rule as the backend.
  - **`/account`:** the name is editable, the email read-only. The phone and address inputs could never be saved, so they're removed, with a note that both are entered at checkout. It has Saving..., success (`role=status`) and error (`role=alert`) states. Save is disabled while the name is unchanged.
  - **`/admin/settings`:** the same name saving. The unsaveable phone and address fields are removed, and `FormField` gets `htmlFor`, so its labels are linked.
- **Verified:**
  - 2 new unit tests (89 of 89), tsc, lint.
  - 20 browser checks: name saved, shown at once and after a reload; empty name; a simulated server error; Saving...; email read-only; no phone or address; admin settings.
- **Found, not changed:** the `/account` page has no `<main>` landmark (existing).

## Password Reset with Mailpit and Gmail (2026-11-27/28)

**Uncommitted.** Asked for by the owner. The only frontend change is `frontend/next.config.ts`, approved by the owner. The reset pages and the API contract are unchanged.

**Frontend change:**
- **The problem:** the Next.js dev server logged every request with its query string, so `GET /reset-password?token=…` put live reset tokens in the terminal log. The cause is `next/dist/server/dev/log-requests.js`, which runs under `next dev` only.
- **The fix:** `logging.incomingRequests.ignore: [/^\/reset-password(?:[/?#]|$)/]`.
  - It drops only that route, which 9 pattern cases confirm. `/`, `/login`, `/forgot-password` and the rest are still logged.
  - `tsc` and `eslint` pass.

**Browser evidence:** headless Chrome, driven over the DevTools Protocol with no package installed, in an in-memory browser context. The stack was Mailpit, `malta_dev`, the backend on `127.0.0.1:4000` and `next dev --hostname 127.0.0.1`.
- **Run 1: 21 of 22 checks.** The one failure was the token in the Next.js log.
- **Run 2, after the fix: 22 of 22.**
  - The forgot-password form leads to the generic "Check your email" screen.
  - A fresh Mailpit email arrived, with one `http://localhost:3000/reset-password?token=<64 hex>` link.
  - The link opens the form, and the token isn't in storage or readable cookies.
  - "Password Updated!" appears. The new password logs in; after logout from `/account`, the old one is refused with "Invalid email or password".
  - Reused, random and malformed tokens get "This link doesn't work".
  - The new password still works after the refused attempts.
  - The browser console had no errors.
  - The backend, Mailpit and Next.js logs held no token, link or password.
- **Unit tests:** frontend 96 of 96, including `tests/password-reset.test.ts` (3 of 3).

**Gmail:** a reset requested from the real form went out through Gmail (`smtp.gmail.com:465`), not Mailpit.
- **Reported by the owner:** the email arrived, the password changed, the old password was refused and the new one accepted.
- **Not completed:** Claude's synthetic Gmail test. Its token expired unused.
- **Not in the backend log:** the owner-reported reset (no `POST /auth/reset-password`). Details in `backend/PROGRESS.md`.

**Starting the frontend locally:** `npx next dev --hostname 127.0.0.1 --port 3000`, opened at `http://localhost:3000`. Plain `next dev` listens on every interface, and Windows allows inbound `node.exe` on Public networks. The command is in `documentV1/architecture.md` §10.

## Password Reset, Admin Access and UX Polish (2026-11-22)

**Uncommitted, awaiting the frontend developer's review.** Asked for by the owner. No backend, contract, security or business-rule change. Run against the local stack the owner was using:
- `next dev` on :3000, the backend on :4100 and a temporary in-memory MongoDB.
- The backend's own live connections showed only `127.0.0.1:58835`.
- `backend/.env` was not loaded, and Atlas was never contacted.
- Synthetic accounts only.

**Password reset.**
- **Backend:** no defect. Tested over the API (29 checks) and with the backend's own `tests/password-reset.test.ts` (9 of 9). Covered:
  - only the SHA-256 hash of the token is stored, with a 30-minute expiry
  - single use, including a parallel race
  - identical answers for known and unknown emails
  - limits per email and per IP
  - bcrypt cost 12
  - old sessions end after a reset
  - no token or password in request logs.

  Locally, emails go only to the backend log, because there is no SMTP (`backend/src/utils/mailer.ts`). Real delivery needs `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`. It worked on 2026-11-07 (`backend/PROGRESS.md`), and any change needs the owner's approval.
- **Frontend defect, fixed test-first:** an expired, used or unknown link showed "Token: Invalid or expired link" under a form that could never succeed, with no way forward. Now `isResetLinkRejected` (`lib/password-reset.ts`, 3 unit tests) sends the page to its "This link doesn't work" screen, which explains that the link expired or was used and offers "Get a New Link". A rejected password still stays on the form.
- **Browser test (10 of 10):**
  - mismatched confirmation and too-common password are refused
  - no token in browser storage
  - a valid reset succeeds
  - the old password is refused and the new one logs in
  - a reused link shows the new-link screen.

**Admin access, verified in the browser (17 of 18):**
- A visitor is sent to `/login?next=…`.
- The admin logs in through the form and lands on `/admin`. The cookie is HttpOnly, and no token is readable from page scripts or storage.
- The dashboard, products, categories, orders, settings and add-product pages work on desktop and mobile, and a reload keeps the session.
- A customer is sent to `/` and gets 403 from `/admin/stats`.
- The one failure is a Next.js dev-only message on admin routes: "Could not validate that a segment in your UI has instant navigation". It comes from the experimental instant-navigation check, and pages render normally. Opting out (`export const instant = false`) or restructuring the client-side admin gate is the frontend developer's call.

**UX fixes, each shown failing in a browser or unit check first:**
- **Login form:** the Email and Password labels weren't linked to their fields, so screen readers announced unnamed fields and clicking a label did nothing. Added `htmlFor` and `id`.
- **Hero carousel (desktop):** the Previous arrow covered the slide text (both at 48 px). The slide padding is now `md:px-16 lg:px-20`; text starts at 80 px at 1024, 1366 and 1920 px.
- **Reduced motion:** the 3-second full-screen intro now skips itself and still signals the hero. The hero shows slides without the blur and slide-in entrance.
- **Contrast** (rendered scan, WCAG AA): 20 failures went to **0** in light and dark modes across 26 views (13 pages × 390 and 1366 px). Changes:
  - hero subtitles to `green-800`
  - catalogue header grey from `#68766B` to `#5B685E`
  - intro text opacity raised.

  Dark-mode devices render the same as light, because the light scheme is forced.
- **Admin tables on phones:** the four wide tables (dashboard, products, orders, categories) now sit in `components/admin/TableScroll.tsx`. It is a named, keyboard-focusable region, and it shows "Swipe sideways to see every column." only while columns are actually out of view (none on desktop).
- **Admin products on phones:** the three counts sit in one compact row.
- **Auth headings:** a dead conflicting `text-2xl` class was removed from four headings. Nothing changes visually; `text-3xl` already applied.

**Verified on the final code:**
- 87 of 87 unit tests and tsc.
- Lint on the source: 0 errors and 13 warnings, unchanged.
- Browser suites:
  - contrast and overflow (52 views)
  - hero (5)
  - labels (4)
  - admin (17 of 18, as above)
  - mobile admin tables (9)
  - reset (10).

**Not run:** the production build and the real-backend integration tests. Memory was about 1.1 GB with the owner's stack running.

**Review of this round (2026-11-22, same day):** every changed and new file was re-read, checking JSX nesting, accessibility, layout, API error handling, auth, security, complexity and imports. Two confirmed defects were fixed:
- **`TableScroll` focus ring was clipped:** the admin cards' `overflow-hidden` cut off the global outline (offset +2 px), so keyboard focus on the products and orders tables showed no ring. It's now drawn inside the box (`focus-visible:-outline-offset-2`). A browser check tabs to each of the four tables and confirms the ring is visible. A mutation (fix removed) made products and orders fail; the file was restored byte for byte.
- **Admin counts misaligned at 320 px:** "Total Products" wrapped and pushed its number 16 px lower. Each card is now a column with the number at the bottom. Aligned at 320 and 390 px.
- **Checked, no defect:**
  - `isResetLinkRejected` handles every backend answer correctly: link refused, malformed token, weak password, both errors, 429, network error. A password error is never treated as a dead link.
  - The `TableScroll` hint measures the table, which is always its direct child on all four pages.
  - Imports and client components follow the codebase.
  - Every file kept its line ending, and no unrelated file changed.
- **Re-verified:** 87 of 87 unit tests, tsc, lint on the changed files (0 errors; 2 existing `<img>` warnings), and the mobile admin suite (9 of 9).

**Found, not changed:**
- **`npm run lint` locally:** `frontend/.next-harness-backup/` (an old `.next` backup from 2026-11-21) is not ignored by the lint config. It adds 1,467 errors and 16,373 warnings and makes `npm run lint` fail; the source itself is clean. Deleting the folder needs the owner's approval.
- **Admin settings:** the password-change `Field` labels aren't linked to their inputs. The form can't be used yet (Q4).
- **Client content:** the Kathmandu address and +977 phone in the footer.

## MVP Repair and UI/UX (2026-11-21)

**Uncommitted, awaiting the frontend developer's review.** Asked for by the owner after manual testing. Backend changes approved by the owner on 2026-11-21: the `onSale` filter and prefix search (`backend/PROGRESS.md`). No other contract, security or business-rule change.

**Verification in this phase:** unit tests, tsc and lint only. The local stack was stopped by Claude Code when the PC ran out of memory (about 700 MB free of 7.8 GB), and the owner chose not to restart it yet. So **no browser check, production build or integration run covers these changes**, and the contrast figures below are calculated from the colour values, not measured on rendered pages. The baseline page scan (before the changes) is listed for comparison.

- **Password recovery: no code defect.**
  - **Exact failure point:** the local stack has no SMTP server. Without `SMTP_HOST`, the backend writes each email to its own log in development (`backend/src/utils/mailer.ts`) and sends nothing.
  - **Evidence:** both reset requests the owner made reached the backend and produced valid links to `http://localhost:3000/reset-password` (addresses masked, tokens not shown).
  - **Verified in the browser** before the stack stopped, 13 of 13 with a synthetic account and the local email log:
    - an unknown email gets the same "Check your email" answer
    - the emailed link opens the form, and a mismatched confirmation is refused
    - the reset succeeds, and the same link is then refused ("Invalid or expired link")
    - the old password fails and the new one logs in
    - no 64-hex token appears in storage or in any monitored event other than the page address
    - an invalid address is blocked by the browser's own email check (nothing sent).
  - **For real delivery:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in the backend environment (never the frontend), pointing at a real mail service. External service: needs the owner's approval. Production refuses to start without them.
- **Offers:**
  - The navbar link is gone (desktop and phone menus).
  - The new home page section `components/layout/HomeOffers.tsx` sits under the hero. It makes one request, `GET /products?onSale=true&limit=8`, with abort on unmount, a loading skeleton, and no section when there are no offers or the request fails. When more than 8 exist, it says "Showing the 8 newest of N offers".
  - `/offers` redirects to `/#offers`.
  - `services/catalog.services.ts` sends `onSale` only as `true`, the only value the backend accepts (new test).
  - Cards reuse `ProductCard`, which still crosses out the regular `price`: the Omnibus question stays open (Blocked).
  - The first hero slide's fixed text "Up to 30% offer" isn't backed by data: today's offers are 11–13%. Client content: flagged, not changed.
- **Live search** (navbar, `components/layout/Navbar.tsx`, `lib/search.ts`):
  - **Matching:** the backend now also matches the start of any word in either name ("re" finds Red Bull, Red Wine and Redwood), case-insensitive. Typo correction and fuzzy matching are not supported.
  - **Requests:** suggestions start at 2 characters, after a 250 ms pause; each keystroke cancels the previous request.
  - **States:** results count only for the query that produced them. A failed request now shows "Suggestions couldn't load" instead of "Searching…" forever.
  - **Keyboard:** combobox and listbox roles; Arrow Up and Down (wrapping), Home and End once a suggestion is highlighted. Enter opens the highlighted suggestion, or the full results page when none is highlighted; before, it always opened the first result. Escape closes the search and returns focus to the search button.
  - **Screen readers and phones:** a screen-reader status announces the count, loading and errors. On phones the panel spans the screen width under the header.
  - The full search page (`/products?search=`) is unchanged and gets the same backend matching.
- **Colour and contrast:**
  - **Baseline** (a page scan on 2026-11-21, before any change; light mode; logged out): failures on every public page, for example `/` 24, `/products` 51, `/cart` 26, `/login` 6. Main causes:
    - the brand green `#35C477` used for text and as white-text button colour (about 2.3:1 with white)
    - `#279d5e` and `green-600` (about 3.5 and 3.2:1)
    - `gray-400` text (about 2.6:1)
    - field borders `gray-200` (about 1.2:1)
    - `red-500`/`red-600` error text (about 3.5 and 4.3:1 on `red-50`).
  - **Dark-mode defect:** `app/globals.css` switched the body to near-white text on black under `prefers-color-scheme: dark` while cards stay white, so text without its own colour was invisible on dark-mode computers. Removed, and `color-scheme: light` set.
  - **Shared fixes in `app/globals.css`:**
    - the focus ring is `green-700` (about 5:1 on white, 4:1 on the black header)
    - default placeholders are `gray-500` (about 4.8:1)
    - `.settings-input` and `.checkout-input` borders are `gray-500`, `green-700` on focus.
  - **Component classes**, changed in 34 files by a context-aware script that only edits class text (same line and line-ending counts per file; each change listed in the scratchpad log):
    - **On light surfaces:**
      - green text → `green-700` (hover `green-800`)
      - grey text `gray-400`/`gray-500` → `gray-600` (about 7.5:1)
      - field borders → `gray-500`
      - green field and focus borders → `green-700`
      - status and error text `red`/`amber`/`orange`/`yellow` 500–600 → 700.
    - **Anywhere:** white-text buttons on light greens → `green-700`, hover `green-800` (about 5:1).
    - **On dark surfaces:** grey 500–700 text → `gray-400` (about 6.8:1 on `#101A17`).
    - **Kept:**
      - the bright brand green on dark surfaces (about 7.9:1 on `#101A17`)
      - decorative dots and tints
      - the Login button, black on bright green (about 9:1); its hover is now `green-700` with white text.
  - **Not yet measured on rendered pages**, so no WCAG claim is made. The page scanner (scratchpad `contrast-probe.js`) is ready to re-run, in light and dark mode.
- **Other UI/UX found:**
  - The footer's 8 links to missing pages and its 4 `href="#"` social links: existing client decisions, left as they are.
  - Small text (`text-[9px]`–`[11px]`, 22 uses) needs a visual review on a phone.
  - Broader layout review needs the browser (pending).
- **Files:**
  - **backend** (see `backend/PROGRESS.md`): `product.schema.ts`, `product.service.ts`, `API.md`, `tests/products.test.ts`, `tests/catalog-models.test.ts`
  - **frontend, new:** `components/layout/HomeOffers.tsx`, `tests/catalog-services.test.ts`
  - **frontend, rewritten:** `app/(store)/offers/page.tsx` (now a redirect), `lib/search.ts`, `tests/search.test.ts`
  - **frontend, edited:** `app/globals.css`, `app/(store)/page.tsx`, `components/layout/Navbar.tsx`, `services/catalog.services.ts`, `types/product.ts`
  - **frontend, class text only** (the colour script): 34 files under `app/(auth)`, `app/(store)`, `app/admin` and `components/`.
- **Edits by someone else during this phase** (not by Claude, left as they are):
  - In `app/admin/products/page.tsx` and `components/catalog/ProductCatalog.tsx`, arbitrary sizes were rewritten to Tailwind scale classes, with the same values (`min-w-[900px]` → `min-w-225`, `h-[420px]` → `h-105`), one at a time, like an editor's class suggestions.
  - A transient `<Image` in the admin products page broke tsc for a moment and was reverted the same minute.
- **Tests run in this phase:**
  - **Backend:** 237 of 237 node tests, 32 of 32 Jest, tsc, Prettier, the build (rewrites the git-ignored `backend/dist`) and `npm audit --omit=dev` with 0 advisories. A mutation check (regex escaping removed) made the injection test fail; restored byte for byte.
  - **Frontend:** 84 of 84 unit tests (79 before, plus 5: 2 for `onSale` and query strings, and failed-search, minimum-length and keyboard tests in `search.test.ts`); tsc; lint 0 errors, 13 warnings (unchanged).
  - **Not run:** the production build, the real-backend integration tests, and the browser regression. The regression script now expects four menu links.

## Frontend Quality Review (2026-11-21)

**Uncommitted, awaiting the frontend developer's review.** Done by the backend developer at the user's request (the frontend developer is away). No backend change, no new feature, no contract change.

- **Review method:** a whole-diff `/code-review` of the complete uncommitted frontend work (10 findings, each checked against the code), plus targeted reviews of the issues already raised. Fixes were written test-first where the logic could be tested without a DOM.
- **Fixed** (the unit-test count went from 71 to 79):
  1. **`collectAllPages` truncated silently at its 20-page cap** (it returned the first 1,000 items with no error; a bug from the MVP phase). It now rejects, after one request.
  2. **`collectAllPages` could duplicate or skip items** if the list changed while it was read (offset pages shift). It now rejects when the total changes between pages, or when an item comes back twice (by `_id`; both category services pass it).
     - **What it still can't see:** a change that keeps the total the same, such as one category added and another removed mid-read, or a rename that moves a category across a page boundary. Either can skip one item without an error, and a missed item comes back on the next load. Every page is fetched exactly once, in order, with no retry; any failed page rejects the whole list. Closing the gap fully would need a snapshot or cursor from the backend, which is a contract change.
  3. **Admin product form: an emptied Stock field saved as 0**, putting the product out of stock (`Number("")` is 0, and `"1e2"` or `"0x10"` were accepted too). New `parseWholeNumber` in `lib/money.ts`, used by `ProductForm.tsx`.
  4. **Navbar search: Enter could open a product from an older query.** Results were kept without the query that produced them, so typing on, or a failed request, left old results active. New `searchState` in `lib/search.ts`. The dropdown says "Searching…" until the current query has its answer, and Enter then goes to the search page.
  5. **An explicit logout could land on `/login?next=<previous page>`** (a regression from the MVP phase), sending the next person to log in on that browser to the previous user's page. `AuthContext` now exposes `endedByLogout`; the admin layout, admin settings and account guards send to plain `/login` after a logout, and keep `next` after an expiry.
  6. **Checkout: "Update your cart" with nothing to update.** The backend's race path (two buyers, last units) answers `ITEMS_UNAVAILABLE` with an empty list. New `itemsUnavailableMessage` in `lib/checkout.ts` says stock changed and to try again (the same idempotency key keeps that safe).
  7. **Catalogue: a clicked category chip overrode the URL** for good, and the page number wasn't reset. A navbar search from inside a category stayed filtered. A new URL search or category now clears the chip choice and goes back to page 1 (`ProductCatalog.tsx`).
  8. **Admin drawer: opening it now moves focus to its first link.** The first attempt failed in the browser regression, because the closed drawer's `visibility` transition left it hidden in the frame where focus was moved. Visibility now changes at once when opening, and still waits for the slide-out when closing.
- **Reviewed, no defect found:**
  - **Redirect safety:** 4 new tests cover `..` segments, encoded backslashes and tabs, case and `#` fragments.
  - **Category pagination against `backend/API.md`:** the limit of 50 is the maximum; both lists sort by unique name, so pages don't overlap.
  - **Leftovers:** no debug logging or TODOs, and only `NEXT_PUBLIC_API_URL` is read from the environment.
- **Left open:** see Still To Do. The offer reference price and the profile fields are client decisions (Blocked); the upload pre-check, `useLocationSearch` and two oversized files are small follow-ups (Pending).
- **Files changed:**
  - **lib:** `lib/pagination.ts`, `lib/money.ts`, `lib/search.ts` (new), `lib/checkout.ts`
  - **services:** `services/catalog.services.ts`, `services/admin.services.ts`
  - **context and pages:** `context/AuthContext.tsx`, `app/admin/layout.tsx`, `app/admin/settings/page.tsx`, `app/(store)/account/page.tsx`, `app/(store)/checkout/page.tsx`
  - **components:** `components/layout/Navbar.tsx`, `components/catalog/ProductCatalog.tsx`, `components/admin/products/ProductForm.tsx`
  - **tests:** `tests/pagination.test.ts`, `tests/navigation.test.ts`, `tests/admin-helpers.test.ts`, `tests/checkout.test.ts`, `tests/search.test.ts` (new).

## Local Development Run (2026-11-21)

The site was run locally the way a developer runs it (`next dev`), connected to a local backend, and checked in a real browser. No source, backend or contract change.

- **Setup:**
  - Frontend `next dev` (Turbopack) on `http://localhost:3000`, bound to `127.0.0.1`.
  - Backend on `http://localhost:4100`, with `CLIENT_URL` set to the frontend origin.
  - `NEXT_PUBLIC_API_URL=http://localhost:4100` is passed only in the process environment; no `.env` file was created or changed.
- **Database isolation:**
  - `backend/.env` points at MongoDB Atlas, so it was **not** used, and its values were never read.
  - The backend ran on a temporary in-memory MongoDB replica set, bound to `127.0.0.1`, with a random database name. The harness checks that target before any model loads, then seeds the dev catalogue and a throwaway admin account.
  - Email was only logged; there were no Cloudinary or Google credentials.
  - Everything is lost when the stack stops.
  - A separate `mongod` Windows service on port 27017 was already running; it was not used or touched.
- **The launcher:** the same harness as before, outside the repository, with a new `--dev` mode. The Google Fonts allow-list proxy stays up for the dev server's lifetime, and `.next` is renamed aside and restored at stop. The repository still has no launcher (Still To Do).
- **Side effect handled:** `next dev` rewrites `frontend/AGENTS.md` at start. It was restored byte for byte after each start (same SHA-256 as before the task), using Next.js's own generator on a copy.
- **Results:**
  - All 21 routes answer 200.
  - **47 of 47** workflow checks (customer 8, admin 15, UX and navigation 16, review fixes 8).
  - **10 of 10** session and credential checks:
    - Logged out, My Orders shows no order.
    - Login works, and a full reload keeps the session (My Orders and order details).
    - Both auth cookies are HttpOnly (`access_token` SameSite=Lax, path `/`; `refresh_token` SameSite=Strict, path `/api/v1/auth`), and `document.cookie` exposes neither.
    - No JWT or token appears in localStorage, sessionStorage or the page HTML.
    - On expiry, `/account` goes to `/login?next=/account`, and logging in there returns to `/account`.
  - **26 of 26** views with Tailwind applied and no horizontal overflow.
- **Network** (one continuous monitor log, 26 minutes):
  - Only `localhost:3000` and `localhost:4100`.
  - No page exceptions, and no console errors beyond the expected 401, 403 and 404 loads.
  - The 4xx responses were all expected: 47 × 401 `/auth/me` while logged out, 7 × 401 `/auth/refresh`, one 403 (customer on `/admin/stats`), one 404 (hidden product).
  - 157 requests were cancelled (`ERR_ABORTED`), with 0 real failures. React's development mode runs each effect twice and aborts the first fetch; the production-build runs had 0.
- **Development-only observations (no action needed):**
  - The Next.js development indicator (bottom left) covers part of the floating cart button on `/products` and `/categories`.
  - `next dev` prints "Could not validate that a segment in your UI has instant navigation" for the admin routes (shown as "1 Insight").
  - Neither appears in production builds.
- **Test-tool problems, not app defects:**
  - A first `next dev` run passed 47 of 47, but a monitor restart cleared its network log, so it was run again on a fresh stack.
  - One rerun failed 30 auth checks: restarting the stack had deleted the browser's test credentials, so no login was ever sent. Fixed by restarting the browser.
  - Git Bash rewrote regex arguments on Windows (fixed with `MSYS_NO_PATHCONV=1`).
- **Not tested:** a real Cloudinary upload; email delivery (logged only); Google sign-in (blocked by a client decision).

## Pages Built

State on 2026-11-21 (the 2026-11-13 version of this table described the offline demo app).

| Route | What it does now | Data comes from |
| --- | --- | --- |
| `/` | Intro animation, hero slider (UX round fixes), featured products, shop by category, testimonials | Featured products: `GET /products?featured=true`. The category tiles (with made-up counts such as "120+ Products") and the testimonials are still hard-coded (open, client decision) |
| `/products`, `/categories` | Shared catalogue (`components/catalog/ProductCatalog.tsx`): search, category filter, server pagination with a compact pager | `GET /products`, `GET /categories` |
| `/products/[id]` | Product detail by slug (the folder is named `[id]`), offer and 30-day lowest price, stock level, related products | `GET /products/:slug` |
| `/offers` | Redirects to the home page's Offers section (`/#offers`) | No page of its own since 2026-11-21; not in the navigation |
| `/cart` | Cart with the €20 minimum and the delivery preview; "Clear Cart" asks first | `localStorage` snapshots (`lib/shop-storage.ts`); the backend reprices at checkout |
| `/checkout` | Login required; delivery fields; one idempotency key per checkout | `POST /orders` |
| `/order-confirmation` | The placed order | `GET /orders/:id` |
| `/orders` | My Orders, details and status timeline | `GET /orders/mine`, `GET /orders/:id` |
| `/wishlist` | Saved products, re-checked on open | `localStorage` snapshots, then `GET /products/:slug` |
| `/account` | Profile view and logout. Editing isn't available (no backend endpoint, Q3) | `GET /auth/me` |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Real accounts, the 2FA code step, password reset | `/auth/*` |
| `/admin` | Dashboard: revenue, today's orders, pending orders, recent orders, per-status counts, product total | `GET /admin/stats`, `GET /admin/orders` (`listAdminOrders`), `GET /admin/products` (`listAdminProducts`, for the product total) |
| `/admin/products`, `/add`, `/[id]/edit` | Product list, filters, form with euro-to-cent conversion and signed image upload | `/admin/products`, `POST /admin/uploads/signature`, Cloudinary |
| `/admin/categories`, `/add`, `/[id]/edit` | Category list and form | `/admin/categories`, `/categories` |
| `/admin/orders` | Filters, status path, delivery date, mark paid | `/admin/orders/*` |
| `/admin/settings` | 2FA switch (works). Profile and password forms are placeholders (Q3, Q4) | `/auth/2fa/*` |
| `/admin/user` | Placeholder text only: "this is admin user pages" (Q6) | none |

## API Integration Status

Checked against `frontend/services/*.services.ts`, `frontend/lib/` and `frontend/context/` on 2026-11-21. Every route the frontend actually calls follows the contract in `backend/API.md`; no contract change was made. Not every backend route is used: Google login isn't built, and the proposed `onSale` filter doesn't exist in the backend (rows below).

| Feature | Backend route | Frontend (2026-11-21) |
| --- | --- | --- |
| Register | `POST /api/v1/auth/register` | Connected |
| Login | `POST /auth/login`, then `POST /auth/2fa/validate` when 2FA is on | Connected |
| Current user and session | `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout` | Connected. Refresh runs inside `apiFetch`: one shared refresh, then one retry |
| Forgot and reset password | `POST /auth/forgot-password`, `POST /auth/reset-password` | Connected (`/reset-password` page) |
| 2FA on and off | `/auth/2fa/enable`, `/verify`, `/disable/request`, `/disable` | Connected in admin settings only. Customers have no switch (product decision pending) |
| Google login | `POST /auth/google` | Not built: decision pending, no client ID |
| Categories | `GET /categories`, `GET /categories/:slug` | Connected |
| Product list, search and pagination | `GET /products?page=&limit=&q=&category=&featured=true` | Connected |
| Product detail | `GET /products/:slug` | Connected (slug in the `[id]` folder) |
| Offers | `GET /products?onSale=true&limit=8` | Home page Offers section (`HomeOffers.tsx`), since 2026-11-21 |
| Checkout | `POST /orders` with an `Idempotency-Key` header | Connected |
| My Orders and order detail | `GET /orders/mine`, `GET /orders/:id` | Connected |
| Admin dashboard stats | `GET /admin/stats` | Connected |
| Admin products, categories and orders | `/admin/products`, `/admin/categories`, `/admin/orders` (status, delivery date, payment) | Connected |
| Product image upload | `POST /admin/uploads/signature`, then a direct upload to Cloudinary | Connected; **never tried with the real Cloudinary account** (mocked tests and the 503 path only) |
| Profile edit, password change | No endpoints | Not available (Q3, Q4) |
| Server-side reads (`serverApiGet` in `lib/api/server.ts`) | Any GET, forwarding only `access_token` | **Built but unused**: no page calls it. Every page reads through the browser client (`apiFetch`) |

## Contract Mismatches

**Resolved during Phases 1–6 (2026-11-18/19).** The frontend types (`frontend/types/`) now follow the API shapes, money is handled in cents (`lib/money.ts`), order statuses use the backend values, and checkout sends the backend's fields. The list below is the 2026-11-13 record, kept for history. The real shapes are in `backend/API.md`.

- **User:** the API returns `{ id, username, email, role, twoFactorEnabled }`. The frontend expects `_id` and `name`, and the context uses role `"user"` instead of `"customer"`.
- **Product:** the API has `nameEn`, `nameNp`, `slug`, `price`, `offerPrice`, `priorLowestPrice`, `unit`, `stock`, `images[]` and `shopRating`. The frontend uses `name`, `image`, `originalPrice`, `rating` and `reviews`. The backend has no reviews, and `shopRating` must be labelled as the shop's own rating.
- **Money:** the API uses whole euro cents. Check that `price: 250` means €2.50 everywhere.
- **Orders:**
  - Statuses: the API uses `pending`, `confirmed`, `packed`, `out_for_delivery`, `delivered` and `cancelled`. The frontend uses uppercase values, plus `PROCESSING` and `SHIPPED`.
  - Payment statuses: the API uses `pending`, `paid`, `failed` and `refunded`. The frontend uses `PAID` and `UNPAID`.
  - `productId` is a string ID, not a number.
- **Checkout:**
  - Fields: the API takes `name`, `phone`, `address`, `locality` and an optional `note`. The frontend sends email and city.
  - Prices: the frontend can't send prices or totals. The API returns them.
  - Order rules: €20.00 minimum, €5.00 delivery below €30.00, free from €30.00. The frontend uses a flat `DELIVERY_CHARGE = 50` and has no minimum.
- **Responses:** success is `{ success: true, data }` and errors are `{ success: false, error: { code, message, details } }`. The `loginUser` function reads `data.message` and `result.user`, which don't exist.

## Missing Features (v1 scope, PRD section 5)

- [x] The store and admin pages read from and write to the API, not `localStorage`. Exceptions: `/offers` (waits for `onSale`), `/admin/user` (placeholder, Q6), and the profile and password forms (Q3, Q4). The cart and wishlist stay in the browser by design, as snapshots
- [x] Product listing pagination from the API
- [x] Product URLs by slug
- [x] Order status timeline on the order page, from `statusHistory`
- [x] Admin pages protected by the server: every admin route checks the role (customer 403 verified); the `/admin` layout reads the user from `GET /auth/me` and only hides the pages
- [x] Image upload through the signed Cloudinary flow (built and unit-tested; a real upload is still to try)
- [ ] SEO basics: the site has one title and description ("Bazaar - Your Online Store"), but no per-page metadata, `sitemap`, `robots` or Open Graph tags (tracked in Still To Do → Pending)
- [ ] Written design approval from the client, as `documentV1/rules.md` requires. None is recorded (tracked in Still To Do → Blocked)

## Problems Found

**Status on 2026-11-21:**
- **Resolved in Phase 2:** the first three problems below (demo passwords; registered passwords kept in plain text in the browser; the admin guard reading `localStorage`). The admin guard now uses `GET /auth/me`, and the backend enforces the role.
- **Still open:**
  - the made-up testimonials and category counts (seen in the home page source)
  - the placeholder footer contact details (`+977 9700000000`, `support@malta.com`, `Kathmandu, Nepal`)
  - features outside the PRD scope.

The original 2026-11-13 entries follow.

- **Demo passwords in the code:** `context/AuthContext.tsx` holds two demo accounts (`demo@malta.com`, and `admin@malta.com` with role `admin`) with passwords in plain text, and they ship to every browser. On 2026-11-13 the backend developer checked, without printing anything, that neither email nor password matches the real admin account or any value in `backend/.env`. So they unlock only the offline screens, which read and write the browser's `localStorage`, and give no access to the API or the database. Remove them when login moves to the API.
- **Registered passwords are kept in plain text in the browser:** `register()` saves each new account, password included, under the `malta-accounts` key in `localStorage`. Anyone with access to that browser can read them, and customers often reuse passwords. Before the site is shown to real users, either connect registration to the API or warn that it's a demo.
- **Admin pages are blocked only in the browser:** `app/admin/layout.tsx` checks `user.role` from `localStorage`, which anyone can edit. That's harmless while the data is fake. Once the pages use the API, the server checks the admin role on every admin route, and the layout should get the user from `GET /auth/me`.
- **Made-up content (audit finding 1):** the testimonials use invented customers, including "Lionel Messi". This is risky under EU consumer rules.
- **Placeholder contact details (audit finding 5):** the footer shows `support@malta.com`.
- **Features outside the PRD scope (audit finding 16):** the wishlist, offers page, admin settings and admin users page. Confirm them with the client, or remove them.

## Security Changes Ready for the Frontend

### Replacing demo login with the API (done in Phase 2, 2026-11-18; steps kept for reference)
1. Login: `POST /api/v1/auth/login` with `credentials: "include"`. On `{ requires2FA: true }`, show the code form and post to `/auth/2fa/validate`.
2. On app load, call `GET /api/v1/auth/me`. A 401 means logged out. Keep only the returned `user` in React state, never a password or token.
3. Register: `POST /auth/register`. Logout: `POST /auth/logout`. Forgot and reset password: `POST /auth/forgot-password` and `POST /auth/reset-password`.
4. On a 401, call `POST /auth/refresh` once, then retry the request. If it fails again, the user is logged out.
5. Delete `DEMO_ACCOUNTS`, the `malta-accounts` and `malta-user` keys, and the `localStorage` writes in `context/AuthContext.tsx`.

### Content Security Policy (tested 2026-11-13, not yet applied)
Add this to `frontend/next.config.ts`, keeping the existing options:

```ts
const isDev = process.env.NODE_ENV !== "production";
const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// Next.js writes inline <script> tags into every page, and nonces would turn off the static
// rendering that cacheComponents relies on, so inline scripts stay allowed.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com https://res.cloudinary.com",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin} https://api.cloudinary.com${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// inside nextConfig:
async headers() {
  return [{ source: "/:path*", headers: securityHeaders }];
},
```

**Why each part is there:**
- **Images:** `images.unsplash.com` serves the current pictures and `res.cloudinary.com` the product images. `blob:` is for the admin image preview (`URL.createObjectURL`).
- **Connections:** `https://api.cloudinary.com` is for direct uploads. In development, `ws:` lets hot reload work and `'unsafe-eval'` is needed by React's dev tools.
- **Fonts:** `next/font` serves the Google fonts from the site itself, so `font-src 'self'` is enough.
- **Inline scripts:** without a nonce, `'unsafe-inline'` stays in `script-src`. The policy still blocks scripts from other sites, framing by other sites, plugins, `<base>` tag hijacking, and connections to unknown hosts.

**What was verified:**
- In a separate production build with `NEXT_PUBLIC_API_URL` set, the headers were present on `/`, `/products`, `/admin`, `/login` and a 404 page.
- The home page has 23 inline scripts, which confirms `'unsafe-inline'` is needed. All script files are served from the site itself, and there are no inline event handlers.

**Not verified:** the policy hasn't been run in a browser.

**Manual check before merging:**
1. Run `npm run dev`, then `npm run build && npm start`.
2. Open DevTools → Console on the home page, products, a product, cart, checkout, login, and the admin product form with an image picked.
3. Check that there are no "Refused to …" CSP errors, and that the pictures and fonts load.
4. If something is blocked, add only that origin to the matching directive.

### Product image upload limits
`POST /api/v1/admin/uploads/signature` returns `maxFileBytes` (5 MB) and `allowedMimeTypes` (`image/jpeg`, `image/png`, `image/webp`). Since 2026-11-13, it also returns a `publicId` and signs **one file** at that name, so request a new signature for each image. Send `FormData { file, api_key, timestamp, public_id, overwrite: "false", allowed_formats, signature }`; there's no `folder` field any more. An image not saved to a product within 24 hours is deleted automatically. Full details are in `backend/API.md`. Before uploading, reject a file whose `file.size` is larger or whose `file.type` isn't in the list. Show a clear message, such as "Images must be JPG, PNG or WebP, up to 5 MB."

This check only helps the user. The server checks each new image's real stored size and format with Cloudinary when the product is saved, and returns a 400 with `error.details.images` if it's rejected.

## Still To Do

**Pending (can be done now):**
- [ ] Frontend developer reviews all of the uncommitted work (Phases 1–6, layout fixes, UX round), then it's committed on a feature branch in focused commits, after the user has seen each staged diff. Nothing is committed yet.
- [ ] **Integration-test launcher:** the repository has no launcher for the isolated backend (the one used on 2026-11-21 lives outside the repo). How to run the tests today: `CLAUDE.md` → Testing. Agree with the frontend developer how to provide one; the backend's order limit stays as it is.
- [ ] Small follow-ups from the whole-diff review, deliberately not fixed (all low):
  - `lib/upload.ts` asks for a signature before checking the file's type and size locally, so a wrong file still uses one of the 60 signatures per 15 minutes and creates an upload ticket. A local pre-check would need the backend's limits copied into the frontend.
  - `useLocationSearch` (`lib/navigation.ts`) doesn't update after a client navigation that keeps the page mounted, so a "Create Account" link can keep an old `?next=`. Harmless: `next` is checked again on use.
  - The admin categories page shows "…" with no error when a product-count request fails.
  - `ProductCatalog.tsx` (about 700 lines) and `app/admin/orders/page.tsx` (about 690) are well over the ~200-line guideline in `documentV1/rules.md`. Splitting them is a refactor for the frontend developer.
- [ ] Copy `frontend/.env.example` to `frontend/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:4000`) for local development; no `.env.local` exists yet
- [ ] Apply the Content Security Policy above, and check it in the browser
- [ ] Run the edited CI workflow (`.github/workflows/ci.yml`: lint, `npm test`, build) on GitHub once the work is pushed, and check that it passes.
  - It has never run on GitHub.
  - Locally on 2026-11-21: lint 0 errors and 13 warnings, 64 tests, and the Turbopack build.
  - CI skips the real-backend integration tests (no backend there).
- [ ] Commit the block that `next dev` adds to `frontend/AGENTS.md`, because `agentFeedback` is on. Otherwise every dev run leaves an uncommitted change
- [ ] SEO basics: per-page metadata, `sitemap`, `robots` and Open Graph tags. The titles depend on the brand-name decision (Blocked)

**Blocked (waiting for a decision or the backend):**
- [ ] Client decisions:
  - the brand name ("Bazaar" or "Malta")
  - the font (Geist or Arial)
  - the footer pages (8 links to routes that don't exist)
  - the made-up testimonials and category counts
  - the placeholder footer contacts
  - customer 2FA
  - whether to add a custom 404 page (`app/not-found.tsx`). It isn't approved, so it isn't an implementation task yet
  - **which price is crossed out on offers** (EU Omnibus rule; legal check advised). Offer prices are shown against the regular `price` ("€12.99, Save €1.50"). The backend also returns `priorLowestPrice`, the lowest price of the last 30 days, which the product page already shows as text. If a price was raised within 30 days, crossing out `price` overstates the discount. Showing `priorLowestPrice ?? price` as the crossed-out figure and the saving is a small frontend change once decided (`ProductCard.tsx`, `ProductCatalog.tsx`, `wishlist/page.tsx`, `products/[id]/page.tsx`)
  - whether to hide the account and settings profile fields (phone, address) until a profile endpoint exists (Q3). Today they can be typed in but never saved
  - written design approval from the client, as `documentV1/rules.md` requires (none is recorded)
  - Q3 (profile edit), Q4 (password change), Q6 (admin users page), Q7 (stock display)
- [ ] Waiting for the backend: sort and price filters (Q1). (Offers: built 2026-11-21, see MVP Repair and UI/UX.)
- [ ] Waiting for the backend: **A-04** (Low). Delivery-date and "mark paid" updates run outside a transaction, so a concurrent cancel can leave a stale history entry and a double click logs payment twice (`documentV1/SECURITY_AUDIT.md` §11; plan ready, needs approval). The admin page's confirmation and one-change-at-a-time only reduce accidental double clicks.
- [ ] Image upload with the real Cloudinary account: never tried. It needs the user's **separate, explicit approval** before anyone uses the real account.

**Backend items that don't block frontend work** (tracked in `backend/PROGRESS.md`):
- [ ] **A-07** (Low): `npm run seed:dev` checks only `NODE_ENV`, not which database it writes to (`documentV1/SECURITY_AUDIT.md` §11; plan ready, needs approval). No frontend involvement.

**Deferred on purpose (need agreement first):**
- [ ] The remaining small tap targets: testimonial dots, footer links, and the 16 px-wide inactive hero dots (24 px would widen the gaps between them, a design change)
- [ ] The admin logout error still uses `window.alert`
- [ ] Contrast measurement (not re-measured since `UX_REVIEW.md`)

**Done:**
- [x] Add an `npm test` step to the frontend job in `.github/workflows/ci.yml` (2026-11-18; uncommitted, and not yet run on GitHub)
- [x] Phase 2 (auth) on `apiFetch` (2026-11-18, uncommitted, see above). `apiFetch` still returns only `data`: the pages write their own text instead of the backend's success `message`.
- [x] Phases 3–6 (catalogue, cart and checkout, My Orders, admin) on the API (2026-11-18/19, uncommitted, see above)
- [x] PR #15 review findings: all resolved by Phases 3–4.
  - The delivery time goes into the note, the field is optional, and its `autoComplete` is fixed.
  - `/categories` reuses the catalogue and reads `?name=`.
  - The price slider (and its cap of 1000) is gone with Q1.
  - The toast timers are cleared, and paging uses the server's page number.
  - `AuthContext.updateProfile` is a Q3 stub.
- [x] Try the full flow in a browser: register, checkout, an admin moving the order to delivered (2026-11-21, isolated local stack, see above)
- [x] Fix the admin page padding and the catalogue overflow (2026-11-21, uncommitted, see above)
- [x] Mobile navigation menu, mobile header, hero carousel, compact pager, focus ring, admin drawer keyboard fixes, Clear Cart confirmation, register password feedback (2026-11-21, uncommitted, see above)
- [x] Connect the store and admin pages to their API routes. Exceptions: `/offers`, `/admin/user`, and the profile and password forms (see Where We Are)
- [x] Fix the contract mismatches above
- [x] Remove the demo accounts and the made-up products and orders. The home page's testimonials and intro content are unchanged (`UX_REVIEW.md`)
- [x] Check image size and type before uploading, using `maxFileBytes` and `allowedMimeTypes` (`lib/upload.ts`)
- [x] MVP integration completion (2026-11-21, uncommitted, see above):
  - category lists read every page
  - login and session expiry return to the right page
  - the integration-test instructions are corrected
  - 31 of 31 real-backend tests, the Turbopack build and the targeted browser checks pass.
- [x] Frontend quality review and stabilization (2026-11-21, uncommitted, see Frontend Quality Review):
  - a whole-diff `/code-review`
  - 8 fixes
  - a full browser regression (47 workflow checks, 26 views)
  - 31 of 31 real-backend tests, 79 unit tests, tsc, lint and the build, all on the final code.

## Change Log

| Date | Change |
| --- | --- |
| 2026-11-13 | File created from a read-only review of `frontend/` after PR #9 |
| 2026-11-13 | Security follow-up: demo credentials checked against the real ones, CSP tested in a separate build (not yet applied), upload limits added to the signature |
| 2026-11-18 | API foundation (Phase 1) written by the backend developer on request: generic response types, the browser client, server-side cookie forwarding and 17 tests. Uncommitted, awaiting the frontend developer's review. PR #15 review findings recorded under Still To Do |
| 2026-11-18 | Phase 1 final fixes after a read-only review: `apiFetch` always rejects (never throws synchronously), refuses a GET with a body, documents why `server-request.ts` has no `server-only` import; CI frontend job runs `npm test`. 19 tests; tsc, lint and build re-run on the final version |
| 2026-11-18 | Phase 2 (auth) on the real API, with the new `/reset-password` page and the 2FA switch; demo accounts removed. 33 unit tests and 7 real-backend integration tests pass; `/code-review` fixes applied. Stopped before Phase 3 for client decisions |
| 2026-11-19 | Phases 3–6 after the client's decisions (2026-11-18): catalogue, cart and checkout, My Orders, admin dashboard, orders, categories, products and image upload, all on the API. 61 unit tests and 29 real-backend integration tests pass; `/code-review` fixes applied. Unused demo stores removed |
| 2026-11-21 | Browser verification on an isolated local stack, functional and styled (Turbopack). Fixed the admin page padding (now on the layout's `<main>`) and the catalogue's horizontal overflow; `/code-review` follow-ups applied. Mobile navigation, font, brand name, footer links and the mobile carousel recorded as open. All 29 integration tests pass when each test file gets its own fresh backend; run together they hit the backend's 10-orders-per-15-minutes limit |
| 2026-11-21 | UX round (user-authorized, same visual style): mobile menu and header, hero carousel (no arrows over text on phones, swipe-aware dots, pausable autoplay), one-line pager with `lib/pagination.ts` (tested first), focus-visible ring, admin drawer out of the Tab order when closed, Clear Cart confirmation, register password feedback. 64 tests, tsc, lint and Turbopack build pass; `/code-review` fixes applied; browser-verified at 390 and 1440 px |
| 2026-11-21 | Final read-only review: the tests (64), tsc and lint re-run and passing; the build and browser checks not re-run; the full-diff `/code-review` not completed (usage limit). Documentation reconciled with the code: "Where We Are", Test Evidence, the page and API tables, Contract Mismatches, Missing Features, Problems Found and Still To Do (Pending, Blocked, Deferred) now describe the integrated app; the history is kept |
| 2026-11-21 | Accuracy corrections after a read-only review: the integration claims now name the exceptions (`/offers`, `/admin/user`, the profile and password forms); the API section says only the routes the frontend calls follow the contract, and lists `serverApiGet` as built but unused; `/admin` also reads `GET /admin/products`; A-04 is described once, A-07 is separate and not a frontend blocker; the custom 404 page is a client decision; SEO and design approval are in Still To Do; the CI item is now a task to run on GitHub; the duplicate API-foundation review item is removed |
| 2026-11-21 | MVP integration completion (user-authorized, no backend or contract change): every MVP backend route confirmed wired to the UI (Google login blocked by a client decision). Category lists read every page (`collectAllPages`, test-first, plus 2 real-backend tests); login and session expiry return to the right page (`loginPath`, `postLoginPath`, test-first); integration-test instructions corrected. 71 unit tests, tsc, lint, 31 of 31 real-backend tests (one fresh backend per file), the Turbopack build and 11 targeted browser checks pass |
| 2026-11-21 | Frontend quality review and stabilization (user-authorized, no backend or contract change): whole-diff `/code-review` (10 findings) and targeted reviews. Fixed: `collectAllPages` truncating silently at its cap and not noticing a list that changed mid-read; an emptied Stock field saving as 0; navbar Enter opening a product from an older query; explicit logout keeping `?next=` (MVP-phase regression); an empty ITEMS_UNAVAILABLE message; a chip overriding a new URL; admin drawer focus on open. Offer reference price and profile fields raised as client decisions. 79 unit tests, tsc, lint, the Turbopack build, 31 of 31 real-backend tests and a full browser regression (47 checks, 26 views) pass on the final code |
| 2026-11-21 | Local development run (no source, backend or contract change): `next dev` on localhost:3000 with the backend on localhost:4100 and a temporary in-memory MongoDB (`backend/.env` targets Atlas and was not used). 47 of 47 workflow checks, 10 of 10 session and credential checks, 26 of 26 views; network only localhost. Corrected the quality review's browser count from 63 to 47 (the run logs show 8 + 15 + 16 + 8) and recorded what `collectAllPages`'s change detection can't see |
| 2026-11-21 | MVP repair and UI/UX (owner request; backend `onSale` filter and prefix search approved and built): password reset traced, no code defect (the local stack has no SMTP; emails go to the backend log), 13 of 13 browser checks; Offers moved from the navbar to a home page section, `/offers` redirects; live search keyboard, error and screen-reader support; dark-mode text bug removed; contrast classes fixed in 34 files plus shared CSS. Unit, tsc and lint pass; browser, build and integration not run (stack stopped for low memory) |
| 2026-11-22 | Password reset, admin access and UX polish (owner request, no backend or contract change): backend reset verified with no defect; frontend reset dead end fixed test-first (`isResetLinkRejected`); admin access browser-verified. Fixed: login labels, hero arrows over text, reduced-motion intro and hero, 20 rendered contrast failures to 0 (light and dark), admin tables on phones (`TableScroll`), compact admin counts. 87 unit tests, tsc, source lint and the browser suites pass; build and integration not run (memory). Local lint breaks on the untracked `.next-harness-backup/` |
| 2026-12-05 | GEO/AEO (owner request; no backend or contract change). Admin Lighthouse SEO 63 is the intended noindex and stays. Added: `/delivery` (8 plain-language answers, every one a rule in code: `lib/delivery.ts`, the 60-minute window, R-09 price check, `/returns`), linked from the footer, the cart and the sitemap; `/llms.txt` (`lib/llms.ts`, categories from the API); robots.txt names 11 AI crawlers, all allowed (owner decision), with the same private paths; home offers, featured and category tiles rendered on the server (`getHomeSections`), so crawlers without JavaScript see 16 product links and 24 prices instead of 0; GroceryStore gains a shop-wide 14-day `MerchantReturnPolicy` (not per product: fresh and opened goods are excepted), plus WebSite on home and ItemList + BreadcrumbList on shop and category pages. Not added: FAQPage markup, delivery times, opening hours, reviews or business details (not decided). Verified: tests 171/171, tsc, lint 0 errors, build; crawler fetches of home, a category, /delivery, llms.txt, robots.txt and the sitemap; browser 11/11 (1366 and 390 px, no repeat fetch, no console errors, axe WCAG A/AA clean on /delivery) |

## Evidence Log (v3 brief, append-only)

One entry per phase of the owner's "MVP Completion, UX Refinement & Quality Assurance v3" brief. Entries are added, never rewritten.

### Phase 0: project safety and initial inspection (2026-11-21)

- **Files created:** `PATCHES/phase0-baseline.diff`, `PATCHES/phase0-baseline-status.txt` (a rollback baseline, new and untracked), and this log entry. No application code changed.
- **Git:**
  - `main` at `007911a`; nothing staged; 2 stashes (unchanged).
  - Status: 58 modified, 6 deleted, 58 untracked.
  - `git diff --stat`: 64 files changed, 4,761 insertions, 8,087 deletions.
  - The baseline patch holds 122 file diffs: tracked changes plus untracked text files, with no binaries and no ignored files. `git apply --check -R PATCHES/phase0-baseline.diff` exits 0.
- **Environment:**
  - 746 MB free of 7,814 MB (`systeminfo`).
  - No Node process; ports 3000, 4100 and 9333 free. Only the owner's `mongod` service is on 27017 (not used).
  - The harness scripts are present in the session scratchpad, with no stale `STOP` or secrets files.
  - `frontend/.next` is the original build output.
- **Design inventory** (`grep -rEo` over `frontend/app` and `frontend/components`; indicators only, matches / files):
  - `bg-clip-text|text-transparent` 0 / 0
  - `blur-3xl|blur-2xl|blur-xl` 1 / 1
  - `animate-bounce` 0 / 0
  - `animate-pulse` 15 / 7 (mostly loading skeletons)
  - `animate-ping|animate-spin` 5 / 5
  - gradients 0 / 0
  - `purple-|violet-|fuchsia-` 10 / 4
  - wide letter-spacing (`tracking-[0.2+]`, `tracking-widest`) 23 / 16
  - no emoji in `components/layout` or the admin layout.
- **Fabricated content found:**
  - `ClientTestimonials.tsx`: 5 testimonials, each rated 5
  - `ShopByCategory.tsx`: 7 hard-coded categories with invented counts ("120+ Products"), linked by name rather than by real slugs
  - the hero slide's "Up to 30% offer"
  - the home page also runs a full-screen intro (`BazaarInto.tsx`) and a cursor glow (`CursorGlow.tsx`).
- **Reference prices still shown** (the brief forbids them until approved):
  - `line-through` in `ProductCard.tsx`, `ProductCatalog.tsx`, `products/[id]/page.tsx` and `wishlist/page.tsx`
  - "% OFF" and "Save €…" on the product page.
- **Source `<h1>` counts per page file:** 0 to 3 (conditional branches); still to be checked in the rendered DOM.
- **Earlier phase already in the tree:** the `onSale` filter and prefix search (backend, tested), the home Offers section, live search and contrast class fixes. Browser verification is still pending; see MVP Repair and UI/UX.
- **Not run in Phase 0:** tests, builds and the browser (read-only inspection).
