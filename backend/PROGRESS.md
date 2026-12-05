# Backend Progress

Last updated: 2026-11-28

Nepali grocery e-commerce API. Stack: Express 5, TypeScript, MongoDB Atlas (Mongoose), Zod, Envalid, Pino.

## Where We Are

**Latest (2026-12-04): Sales & Analytics, permanent product deletion, HamalBazar rename.** Uncommitted; owner requests. Contract in `API.md` → Admin analytics and Products.
- **Sales & Analytics (V1):** `GET /admin/analytics?from&to` (admin only; Malta days, at most 731). Revenue counted on the delivery day from the `delivered` status entry; pending, cancelled and refunded orders never count; product sales and delivery fees reported apart; best sellers from order snapshots; previous period of equal length; daily and monthly series. Admin page `/admin/analytics` ("Sales & Analytics" in the admin menu): presets (this month, last month, last 3 months, this year) and a custom range, five cards, daily trend with the previous period (SVG, keyboard tooltip, table view), monthly columns, top 10, product table, and a plain-language definitions box. No chart dependency added (Recharts evaluated; plain SVG/HTML is enough). Colours validated with the dataviz script (#00753E and #C0780A, all checks pass).
- **Purchase cost:** optional admin-only `costPrice` on products (admin form field "Purchase Cost"); new order lines snapshot it as `costSnapshot` (excluded from every customer response). Gross profit only on costed lines; missing cost reads "Unavailable", never zero. No cost invented for existing products or orders, so current data shows profit as unavailable until the owner enters costs.
- **Permanent deletion:** `DELETE /admin/products/:id` with `{ confirmName }`: archived products only, exact name, refused (409 `PRODUCT_HAS_HISTORY`) when any order of any status or any stock record refers to it; images through the removal queue (shared files kept). Admin UI: Archived view has Unarchive and Delete permanently (typed-name dialog showing the server's reason); "Out of stock" badge. Carts and wishlists are browser-only: a deleted product in a cart is refused at checkout (`ITEMS_UNAVAILABLE`).
- **Rename:** the brand is now **HamalBazar** everywhere (`SITE_NAME` in `frontend/lib/site.ts`; auth pages, intro, order confirmation and admin panel now read it). "Malta" as the country is unchanged.
- **Evidence:** backend `npm test` 407/407 (new `tests/analytics.test.ts` 12 and `tests/product-lifecycle.test.ts` 8, both red first), Jest 32/32, tsc, Prettier, build. Mutations: cost visible to customers, missing cost as zero, UTC days, and each of the three deletion guards: all caught; "non-delivered orders as revenue" is not caught because revenue requires a delivered history entry (the status filter is an index filter, not the guard). Frontend 167/167 (cost field and range presets red first), tsc, lint 0 errors, production build. Browser 19/19 against a throwaway backend (rename, analytics desktop and 390 px, presets, custom-range validation, lifecycle refusal and deletion, axe on each dialog: no violations). autocannon: the general rate limit stops the analytics endpoint at 300 requests a minute. Lighthouse /products 91/100/96/92.
- **Open:** the home page returns `NO_LCP` in Lighthouse (reproducible; likely the full-screen intro animation; not investigated further). The pre-deployment audit of the same day is reported in the conversation, not here.

**Latest (2026-12-01): archive (soft delete) for orders and products.** Uncommitted; owner request. Contract in `API.md` → Products and Admin orders.
- **DONE, VERIFIED (backend):** `deletedAt` and `deletedBy` on products and orders; `skuSnapshot` on new order lines (also kept by a customer's own edit). `POST /admin/{products|orders}/:id/archive` and `/restore` (admin only: `requireAuth` + `requireRole("admin")`); `archived=true` lists them; the normal admin lists and `ordersToday` leave them out.
  - **Products:** archiving also sets `isActive: false` (out of the shop and checkout). Refused (409 `PRODUCT_IN_OPEN_ORDERS`) while an open order contains it, in one transaction that writes the product first, so a parallel checkout conflicts and retries. Editing an archived product is a 409 `PRODUCT_ARCHIVED`; restoring keeps it hidden. `DELETE /products/:id` (hide) is unchanged.
  - **Orders:** only `cancelled` and not `paid` (409 `ORDER_NOT_ARCHIVABLE`), one conditional update. Admin-side only: the customer still sees the order.
  - No new index and no migration: older documents have no `deletedAt`, which `deletedAt: null` matches.
- **DONE, VERIFIED (admin panel, owner-authorized):** Products: the old trash button (it only hid the product) is now **Archive**, with a confirmation dialog that shows the server's refusal; an Archived view with Restore. Orders: Archive and Restore in the order details, with the reason shown when an order can't be archived; an Archived view; order lines show their SKU. Shared `components/admin/ArchiveDialog.tsx` (focus starts on Cancel; Escape closes only it); `orderArchiveBlock` in `lib/order-display.ts` mirrors the backend rule. `components/admin/products/DeleteProductDialog.tsx` removed (unused).
- **Evidence:** `tests/archive.test.ts` 11, red first (10 failing on the missing routes and rules; the race test passed trivially before the feature existed). Mutations, each restored byte for byte: open-order guard off → test 3 fails; cancelled-only rule off → test 7 fails; archive without the transaction → test 3 fails (a refused archive left the product archived).
  - **Limit:** the race test (8 rounds) did not catch the no-transaction mutation, because the archive always won the race in practice. The deterministic test 3 is what proves the rollback.
  - Backend `npm test` 387/387 (one file at a time, for memory), Jest 32/32, tsc, Prettier, build, audit 0 vulnerabilities. Frontend: tests 162/162 (the new rule test red first), tsc, lint 0 errors, production build.
  - Browser: 18/18 checks of both admin pages against a throwaway backend (in-memory replica set on port 4100, `backend/.env` never read, launcher deleted afterwards), including axe with each dialog open (no violations). `malta_dev` untouched.
- **Not done:** a real-backend frontend integration test for the four new service calls; `FRONTEND_PROGRESS.md` is not updated for this round.

**Latest (2026-11-29): R-09 checkout price-change confirmation.** Backend and its tests committed on `feature/malta-delivery-baseline`; the frontend part (`lib/checkout.ts`, the checkout page) stays uncommitted with the rest of the frontend API integration, which awaits the frontend developer's review. Contract in `API.md` (Orders, error codes).
- **DONE, VERIFIED:** each checkout line carries `price`, the unit price the customer was shown (required, positive whole cents). `createOrder` compares it with the current price (`offerPrice ?? price`) using the products it already loads (no extra queries), after `ITEMS_UNAVAILABLE` and before the minimum. Any difference is a 409 `PRICES_CHANGED` (`items[{ productId, shownPrice, currentPrice }]`, `subtotal`, `deliveryFee`, `total` at today's prices); nothing is ordered or reserved and the `Idempotency-Key` stays free. The shown price is never charged. The frontend checkout puts today's prices in the cart, lists each change and the new total, and placing the order again confirms them; a further change is refused again. If the new prices fall under €20, the message asks for more items instead.
- **Evidence:** backend `tests/checkout-prices.test.ts` 8 (red first: 8 failing on the strict schema; mutation of the comparison: 6 of 8 fail); `npm test` 376/376; Jest 32/32 (the tampering test's checkout lines now carry a valid `price`; a non-strict checkout schema makes it fail); tsc; Prettier. Frontend `tests/checkout.test.ts` 10 (4 new, red first); `npm test` 139/139; tsc; ESLint 0 errors on the source. Real-backend integration on isolated in-memory backends: store 12/12, admin 12/12, v1 5/5 (new R-09 test: admin raises a price, checkout gets `PRICES_CHANGED`, the confirmed resubmit with the same key places one order at the confirmed total).
- **Test harness:** `tests/helpers/shown-prices.ts` fills `price` with the current price for older tests that aren't about price changes (their assertions are unchanged).
- **OWNER DECISION REQUIRED / deploy:** `price` is now required, so a browser still running the previous frontend bundle gets a 400 at checkout until it reloads: deploy frontend and backend together. Not browser-verified yet (unit and real-backend tests only).

**Latest (2026-11-29): order emails (V1).** Committed and pushed (`c0383f2`..`e2f2c8e`). Placing an order writes two `Notification` jobs (`order-owner`, `order-customer`) in the order's transaction (unique per order and kind), so they exist exactly when the order does. A worker started by `server.ts` (woken after each checkout, never awaited, plus a sweep every minute) claims each job atomically, sends it, and marks it `sent` only when the SMTP server accepted the recipient (`mailer.send` now returns `{ delivered, simulated }`). Failures stay `pending` with backoff (1, 5, 15, 60, 360 minutes; 8 attempts, then `failed` and an error log); no SMTP in development gives `logged`; no owner address gives `skipped`. Delivery is at least once (a crash between acceptance and the status update can repeat one email). The claim uses `findOneAndUpdate(..., { returnDocument: "after" })`: a deprecation cleanup (Mongoose 9 deprecates `new: true`), not part of the notification fixes. A cancelled order's waiting emails are skipped (`ORDER_CANCELLED`); the status is checked just before sending, so a cancellation in the moment between that check and the mail server's acceptance can still let one "received" email through. **New setting `ORDER_NOTIFY_EMAIL`:** required in production (startup fails without it), optional in development. **Deploy:** startup still builds the `notifications` indexes itself; once the production index check (`npm run db:indexes`, uncommitted index-safety work) is committed, run `npm run db:indexes -- --apply --database=<name>` before the first production start. Tests: `order-notifications` 13, `order-notifications-async` 1 (real mailer and schedule, slow local SMTP: checkout answered before delivery), `mailer-acceptance` 1, `order-notify-config` 2; mutation checks on the claim and on acceptance. at `e2f2c8e`: `npm test` 280/280, Jest 32/32, tsc, Prettier (368/368 on the full working tree); integration store 12, admin 12, v1 4 on isolated backends. `backend/.env.example` lists `ORDER_NOTIFY_EMAIL` (empty). No real email was sent.

**Latest (2026-11-29): V1 completion round 1.** Uncommitted, separate from the committed baseline (`f5526de`). Contract in `API.md`.
- **Inventory audit trail:** every admin stock change writes a `StockAdjustment` (`before`, `after`, `change`, optional `reason`, admin, time) in the same transaction as the guarded stock write; a refused or failed edit records nothing. `PATCH /products/:id` takes an optional `stockReason` (1–200, only with `stock`). New `GET /admin/products/:id/stock-history`. Order-driven stock changes stay on the orders. **Deploy note:** the new collection's index `{ product, createdAt, _id }` must be created with `npm run db:indexes -- --apply --database=<name>` before a production start (startup is check-only).
- **Password change:** `POST /auth/change-password` (`{ currentPassword, newPassword }`, rate-limited like login). The new password follows the register policy; a wrong current password is a 400 on its field (never a 401); one guarded update bumps `tokenVersion`, so every other session ends and this device gets new cookies; parallel changes: exactly one wins.
- **Admin customers (read-only):** `GET /admin/users` (newest first, `q` on name or email matched as plain text, `role`) and `GET /admin/users/:id` (order count and latest 5). Only safe fields. No edit, disable or delete (owner decision).
- **Tests:** `stock-history` 7, `password-change` 7, `admin-users` 6, each red first; mutation checks (history outside the transaction; no `tokenVersion` bump; unguarded update; unescaped search) all fail as they should. Full run: `npm test` 351/351, Jest 32/32 (CI-style, no `.env`), tsc, Prettier.
- **Not run:** builds, integration tests and browser checks (next round). The running dev backend (`dev:local`, `malta_dev`) reloaded and now serves the new routes (checked: 401 without a session); its `model.init()` created the empty `stockadjustments` collection and index in `malta_dev`. No existing data was changed.

**Latest (2026-11-28): Admin Commerce Management, Phase A (product management).** Uncommitted. Contract in `API.md` → Products.
- **SKU (optional):** stored trimmed and upper-case; a partial unique index `sku_unique` (only products that have a SKU), created by Mongoose's `autoIndex` on startup. `malta_dev` was checked first: 360 products, none with a SKU, so no conflicts and no migration. Admin-only; never in public responses. Admin search also matches an exact SKU.
- **Stale-stock protection:** `PATCH /products/:id` with `stock` must send `expectedStock`. One conditional write (`{ _id, stock: expectedStock }`) in a transaction with the rest of the edit; otherwise 409 `STOCK_CHANGED` with `details.currentStock`, and nothing is saved. Order stock logic is unchanged.
- **Admin list:** `stockStatus=low|out` (low = 1–5) and `sort=` (newest, oldest, name, price, stock), also on search results.
- **Admin UI:** SKU field; an error under each field (and the API's field errors mapped there); focus on the first problem; one request per save even on a double click; a stock conflict shows the current stock and keeps what was typed.
- **Tests:** `tests/admin-products.test.ts` (17, replica set), including a staggered race with real orders, both arrival orders seen; a mutation check (guard removed) fails it. Two older tests in `products.test.ts` were updated for the new `expectedStock` rule. Backend 302 node tests + Jest 32; frontend 119 (`tests/admin-product-form.test.ts`, 7 new). Browser: 12 admin UI checks with admin responses answered in the browser (no admin login was available); the backend side is covered by the HTTP tests.
- **Verification gates (same day):** `explain("executionStats")` of every admin list query, read-only on `malta_dev` (MongoDB 8.0.4) and in `tests/product-query-plans.test.ts` (2,000 products, 8.2.6). Found and fixed test-first: the exact-SKU search scanned every product, because a partial index is only used when the query includes its `$type: "string"` condition. Sorts by price, stock or name and the stock-status filters have no index (a bounded top-20 in-memory sort, or a full read of about 360 products); accepted at this size, to revisit past about 5,000 products. Declared vs. existing indexes in `malta_dev`: no missing, extra or redundant ones.
- **Production index safety:** `autoIndex` and `autoCreate` are off in production; startup checks the indexes (read-only) and refuses to run if one is missing or has different options. Indexes are created deliberately with `src/scripts/db-indexes.ts` (report by default; `--apply --database=<name>` to create; never drops). `tests/db-indexes.test.ts` (8), including a real production-mode startup in a child process and a mutation check. Process in `architecture.md` §8.
- **Open:** real-browser E2E of the admin flow by the owner (Option B), then Phase D (stock-adjustment endpoint and audit trail), C (bulk import), F, B, E as planned. Next.js dev reports an "instant navigation" insight on every admin route; it predates Phase A.

**Earlier (2026-11-27/28): password reset through Mailpit and Gmail, localhost-only API.** Uncommitted.
- **Local binding (security fix, test-first):** the API listened on every interface (`::`), and Windows has "Node.js JavaScript Runtime" allow rules for the Public profile, so it was reachable from the Wi-Fi.
  - New `HOST` setting (`env.ts`): `127.0.0.1` in development and tests, `0.0.0.0` in production. `server.ts` passes it to `listen()` and logs the real address. `HOST=127.0.0.1` is also in `.env.development.local`.
  - Tests: `tests/listen-host.test.ts` (5) and one in `tests/startup-and-email.test.ts`, which checks every network address of the machine refuses. Two mutations caught.
  - Verified live: `127.0.0.1` and `localhost` work; the Wi-Fi IPv4 and global IPv6 addresses refuse.
  - The firewall rules are unchanged (owner's decision, needs admin).
- **Mailpit (local inbox):** `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025` in `.env.development.local`. Mailpit 1.34 runs with `--smtp 127.0.0.1:1025 --listen 127.0.0.1:8025`.
  - Delivery verified.
  - A full browser reset passed 22 of 22 checks in headless Chrome, with the link taken from Mailpit:
    - new password works, old one refused
    - reused, random and malformed tokens refused
    - only a hash stored, with a 30-minute expiry.
  - Details in `FRONTEND_PROGRESS.md` → Password Reset with Mailpit and Gmail.
- **Gmail (real delivery):** `backend/.env.gmail.local` (ignored by Git) holds only `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`.
  - It is loaded after the local file, so it overrides only SMTP. The precedence was tested with dummy files.
  - The command is in `documentV1/architecture.md` §10. No code change was needed: port 465 means TLS from the first byte.
  - Gmail accepted the TLS login (`verify()`, nothing sent).
  - A reset request from the real form reached Gmail (port 465 to Google), and Mailpit received nothing.
- **What is verified, and how:**
  - **Reported by the owner:** a reset email arrived in Gmail, the link changed the password, the old password failed and the new one worked.
  - **Not completed:** Claude's synthetic Gmail test (a `+malta-reset` address). Its token was never used and expired at 22:39 on 2026-11-27.
  - **Not recorded anywhere:** the backend log of 2026-11-27 has no `POST /auth/reset-password` and no successful login after the Gmail email. The account the owner reset is not identified.
- **Logs:** the backend never logs tokens or reset links. The Next.js dev server logged `/reset-password?token=…` until `frontend/next.config.ts` got `logging.incomingRequests.ignore`, approved 2026-11-27.
- **Checks:** 277 of 277 node tests, Jest 32 of 32, tsc and Prettier after the `HOST` change. Password-reset tests: backend 9 of 9, frontend 3 of 3. Frontend unit tests 96 of 96.

**Earlier (2026-11-22, order changes): customers can edit or cancel their own pending orders for 60 minutes.** Uncommitted.
- **Endpoints:** `PATCH /orders/:id` (quantities, removals, and the order's phone, address and locality) and `POST /orders/:id/cancel`. `GET /orders/:id` now also returns `editableUntil`. Contract in `API.md` → Orders.
- **How it works:**
  - Ownership, `pending` and the 60-minute window are checked on the server; otherwise 409 `ORDER_NOT_EDITABLE` with the reason.
  - Lines keep their checkout price; totals, delivery fee and the €20 minimum are recomputed on the server.
  - One transaction covers the order and every stock change (a conditional decrement for more, an exact return for fewer, removed or cancelled). Parallel changes conflict and are re-checked.
  - Every change is logged in `statusHistory` for the admin.
- **Tests:** 16 tests (`tests/order-edit.test.ts`) cover:
  - ownership, expiry and status
  - stock both ways, removal, and cancel once
  - invalid input, rollback and the minimum
  - concurrency: parallel cancels, cancel against admin confirm, parallel edits, and edit against cancel.

  5 mutations were caught: the owner filter, the window, the `pending` check, the stock condition, and the still-sold condition.
- **Price precision:** checked. All 360 products and all orders store integer cents. `34.659999…` is the raw float inside the spreadsheet cell; the importer stores 3466.
- **Decision to confirm:** an edited line keeps its checkout price rather than being re-priced at the current shop price.

**Earlier (2026-11-22, final): site on `malta_dev`, catalogue, client import, profile editing.**
- **Site switched:** frontend :3000 (`frontend/.env.local`, ignored by Git) → backend `npm run dev:local` :4000 → `malta_dev`. 14 of 14 checks; live connections only to 127.0.0.1:27018.
- **Generated catalogue:** 200 products, the original 100 untouched, test-first.
- **Client catalogue from `seed data/ASHOK.ods`** (`npm run import:local-client`; rules in `documentV1/architecture.md` §10):
  - 161 eligible; **160 imported**: 119 visible, and 41 alcohol imported hidden.
  - 1 conflict with a generated slug (SUNFLOWER OIL 1 L), reported, not forced.
  - 21 rows skipped for having no price; 4 tobacco rows excluded.
  - 2 categories added (Tea, Eggs).
  - Re-run inserted 0. The existing 200 products and all orders were unchanged.
  - Verified: 6 tests, 4 mutations caught, and 22 database, API and browser checks.
- **Profile editing:** `PATCH /auth/me { username }` (strict; the user comes from the session). 5 tests, plus a mutation (non-strict schema) caught. The frontend account and admin settings pages save the name only. 20 browser checks.
- **Checks:** 255 of 255 node tests, Jest 32 of 32, tsc, Prettier, the build and `npm audit` (0); frontend 89 of 89, tsc and lint.

**Earlier (2026-11-22, last): persistent local development database `malta_dev`.** The workflow is in `documentV1/architecture.md` §10. Uncommitted.
- **What changed:**
  - Malta's own `mongod` on 127.0.0.1:27018: a one-node replica set with data on disk, because checkout needs transactions. The shared Windows service on 27017 is a standalone server and stays untouched (owner's decision).
  - New scripts: `db:local`, `dev:local`, `seed:local`, `seed:local-admin` and `backup:local`, using `backend/.env.development.local` (ignored by Git), which never loads `backend/.env`.
  - **New guard `LOCAL_DB_ONLY`** (`src/config/local-db.ts`, wired in `env.ts`, written test-first): with it set, startup refuses any `MONGODB_URI` that isn't on this machine. Covered by 5 tests, and two mutations were caught: the guard disabled, and a prefix-match host check.
- **Data:**
  - The temporary database was backed up first (`%USERPROFILE%\malta-dev-backups\2026-11-22-tempdb-…`).
  - The owner chose to migrate their own account, its order, the order counter and the catalogue with original IDs. 11 synthetic accounts, their sessions and 2 test categories were left out.
  - Seed run twice: 0 created, 0 duplicates.
  - Local admin created once with `seed:admin`.
- **Verified:** 25 of 25 persistence checks against `malta_dev`, on a separate test backend (port 4200) restarted once:
  - registration, login, admin access and customer 403
  - checkout (a transaction), with order numbers continuing from the migrated one
  - password reset end to end
  - account, order and admin survive the restart
  - catalogue unchanged
  - every connection loopback, the database at 127.0.0.1:27018.

  Also: 242 of 242 node tests, Jest 32 of 32, tsc, Prettier, the build and `npm audit` (0).
- **Not changed:** the running stack (frontend :3000, backend :4100 on the temporary database). Switching it to `malta_dev` means restarting the backend with `npm run dev:local`.

**Earlier (2026-11-22, later): password reset and admin access verified, frontend fixes.** No backend change.
- **Password reset:** the backend works as designed (API checks, and 9 of 9 in `tests/password-reset.test.ts`). The real defect was on the frontend: an expired or used link left a dead-end form. That's fixed test-first.
- **Admin access:** browser-verified.
- **UX fixes:** login labels, hero arrows, reduced motion, rendered contrast at 0 failures, admin tables on phones.
- Details in `FRONTEND_PROGRESS.md` → Password Reset, Admin Access and UX Polish.

**Earlier (2026-11-22): admin access checked, no code change.** Run against a temporary in-memory database on a local stack (`backend/.env` not loaded, Atlas never contacted).
- **How admins log in:** there is no separate admin login. Admins use `/login`, and `postLoginPath` sends them to `/admin`. The only way to get the admin role is `npm run seed:admin`. It hashes with bcrypt, and re-running it resets the password and ends every session. Registration always makes a `customer`, even when sent `role: "admin"`.
- **What protects admin pages:** `requireAuth` plus `requireRole("admin")` on every admin route and on product and category writes. The admin layout only hides pages.
- **Verified:** 32 of 32 API checks:
  - Admin: login and cookie flags; stats, orders, products and categories read; a category written and deleted.
  - Customer: 403 on every admin route.
  - 401 for no cookie, a garbage, expired, wrong-secret or 2FA-pending token.
  - Foreign-Origin write refused.
  - Logout revokes the access and refresh tokens.
  - Same 401 for a wrong password and an unknown email.
  - `seed:admin` rotation: the new password works, the old one is refused.

  Also: six admin pages return 200, and 7 of 7 frontend navigation tests pass.
- **Not verified:** the in-browser redirects (free RAM was about 765 MB). Whether Atlas has an admin account was not checked.
- **The local admin is throwaway:** it disappears with the temporary database. Recreate it with `seed:admin`, and only against a database you've confirmed is the right one. Its password is kept outside the repository.

**Earlier (2026-11-21, uncommitted, approved by the user):** two additive changes to `GET /products`, built test-first. See Catalog below and `API.md` → Products.
- `onSale=true` lists only products with a live offer.
- Search (`q`, public and admin) also matches the start of any word in either name, case-insensitive ("re" finds "Red Bull").

Verified: 237 of 237 node tests (2 new tests, 3 new index cases), 32 of 32 Jest, tsc, Prettier, the build, and `npm audit` with 0 advisories. A mutation check (regex escaping removed) made the injection test fail; the source was restored byte for byte. No other backend change; no schema, index or security change.

Phase 2 (backend foundation and auth) is finished and merged in [PR #5](https://github.com/biswash12-stac/malta-project/pull/5).

Phase 3 (catalog API) is merged in [PR #6](https://github.com/biswash12-stac/malta-project/pull/6). Signed Cloudinary uploads were tested against the real account.

The auth upgrade, signed uploads and audit fixes 2, 3 and 4 are merged in [PR #7](https://github.com/biswash12-stac/malta-project/pull/7), so `main` is at `b0fa302`, with all 123 tests passing on 2026-11-07. Real Google sign-in hasn't been tried, because it needs your account.

Phase 4 (orders) is merged in [PR #8](https://github.com/biswash12-stac/malta-project/pull/8), so `main` is at `411dcc5`. Checkout was tested in Postman against Atlas: the order saved, fees were correct and stock was deducted. The other order routes have automated tests only.

Real password reset and 2FA emails were tested on 2026-11-07 with a test account: the emails arrived, the reset token worked once, and 2FA login waited for the code. Real Google sign-in is still untested.

Phase 6 (admin dashboard) started on 2026-11-13. The backend part, `GET /admin/stats` (FR-18), is merged in [PR #10](https://github.com/biswash12-stac/malta-project/pull/10), with automated tests only. All 147 tests passed on 2026-11-13.

PRs #11 (Jest and Supertest), #12 (checkout idempotency, readiness probe, API version header), #13 (upload hardening and CI) and #14 (upload lifecycle, security fixes, dev seed and A-01) are merged; the last merge is `4f4f260`.

The upload-ticket lifecycle, the development seed, the security fixes S-01, S-03, S-04, S-05, S-07 and S-09, and the code-review fixes R-1, R-2, R-3, R-4, R-5, R-6, R-9, R-10, R-11 and R-14 are committed as `34e2afb` (2026-11-15) and merged into `main` in PR #14 (see below). S-02, S-06 and S-08 are still open. R-7 was fixed, then superseded by R-11. R-8, R-12 and R-13 were decisions with no code change (`documentV1/SECURITY_AUDIT.md` §9a).

A production-readiness audit on 2026-11-15 found no Critical or High backend issues; its findings and their status are in `documentV1/SECURITY_AUDIT.md` §11. A-01 (2FA guess limit) is implemented, tested and committed as `e18e27a` (2026-11-16), on top of `34e2afb`, and merged into `main` in PR #14. Its final-review follow-ups were finished on 2026-11-16. Only the shared test-client timeout remains, as a separate task (see Still To Do → A-01 follow-up).

[PR #14](https://github.com/biswash12-stac/malta-project/pull/14) (`feature/lifecycle-and-seed` into `main`) was opened on 2026-11-16 and **merged** the same day as merge commit `4f4f260` (a regular merge, so the commit hashes here stay valid). Nothing is deployed: CI has no deploy step, and whether the hosting services deploy from `main` automatically hasn't been checked. It brought `34e2afb`, `e18e27a`, `97be2be` (docs), `deba14c` (Jest fixture fix) and `ba2502d` (docs). The first CI run (`43913147795`, on `97be2be`) failed: `tests/jest/production-cookies.test.ts` switches to `NODE_ENV=production` but didn't set `SMTP_PORT`, which production requires. Locally `backend/.env` supplied it; CI has no `.env`, so envalid exited and the suite couldn't run. `deba14c` adds `SMTP_PORT: "587"` to that test. CI run `43916518938` on `deba14c` passed: backend type check, node:test 235/235, Jest 6/6 suites and 32/32 tests; frontend lint and build. Run `43931920458` on `ba2502d`, the PR's last commit, passed too. After the merge, CI run `43933301126` on `main` at `4f4f260` passed (backend and frontend jobs). The security findings and launch tasks listed under Still To Do are still open.

A whole-repo audit found 20 issues. Findings 2, 3, 4, 8 and 9 are done, and the other 15 are still open (see Still To Do).

A second security audit on 2026-11-13 found no Critical or High issues in the backend. Production dependencies in both apps have 0 known advisories, and no secrets are in Git or its history. Tests were added for three behaviours that weren't proven yet: registration ignores `role`, `$` operators in JSON bodies return a 400, and production cookies are Secure. The open items are frontend and deployment work, listed under Before launch and in `FRONTEND_PROGRESS.md`.

The security audit's code fixes are done. Finding 9 (production secrets) is a launch task. Finding 11 (registration reveals taken emails) still waits for email verification at registration.

## What Is Built

### Foundation
- Express app with helmet, CORS for one frontend address (`CLIENT_URL`, with credentials, and only the `Content-Type`, `Authorization` and `Idempotency-Key` request headers), cookie parsing, a 32 KB body limit and request logging
- MongoDB connection, with a clean shutdown when the server stops. The server won't start if an index can't be built
- Environment checks at startup: the server won't start if a required value is missing or invalid
- One error handler for the whole API, using the standard error format
- Health check at `GET /api/v1/health`, and a readiness check at `GET /api/v1/health/ready` that returns 503 when MongoDB doesn't answer a ping. Neither is rate limited or logged
- Every response carries an `X-API-Version: 1.0.0` header, including errors and 404s

### Auth
- User model with `username`, `email` (unique), optional `passwordHash`, `role`, `tokenVersion`, Google, password reset and 2FA fields, and `createdAt`
- Passwords hashed with bcrypt and never returned by the API
- Two httpOnly cookies: `access_token` (15 minutes) and `refresh_token` (7 days, stored only as a hash). Tokens never appear in response bodies
- `POST /auth/refresh` replaces the refresh token each time. Reusing a replaced token after 10 seconds ends all of that user's sessions
- Forgot and reset password: emailed link, valid 30 minutes, works once, ends all sessions. The response doesn't reveal whether the email has an account
- Email 2FA: 6-digit code valid 10 minutes, stored as an HMAC. Guesses are limited per account, not per code: at most 5 in a fixed 15-minute window, and a new code doesn't reset them. The 5th wrong guess cancels the code and holds back new codes for 15 minutes (A-01). It also applies to Google login
- Google login with `POST /auth/google`: creates a customer for a new email and links existing accounts safely
- Nodemailer mailer: uses SMTP when set, and logs emails in development when it isn't
- `requireAuth` and `requireRole("admin")` middleware
- 20 attempts per 15 minutes per IP address, shared by register, login, Google login, password reset and the five 2FA routes (one counter per IP, not one per route)
- 10 failed logins per 15 minutes per account
- 300 requests per minute per IP address across the API, with the health check excluded
- Common passwords and single repeated characters are rejected at registration
- Admin account created only by `npm run seed:admin`
- Register, login, me and logout tested in Postman against Atlas, before the `tokenVersion` and auth upgrade changes
- `tokenVersion` on each user: logout and the admin seed cancel all of that user's tokens
- Admin seed refuses customer emails and passwords under 12 characters
- Admin password changed to a 12+ character one, and the spare `admin@example.com` account is gone
- `TRUST_PROXY_HOPS` setting, required in production, so rate limits can't be dodged with a fake IP

### Catalog
- Category model: `name`, `slug` (unique), `isActive`
- Product model: `nameEn`, `nameNp`, `slug` (unique), `description`, `price` and `offerPrice` (whole cents), `unit`, `stock`, `images[]`, `category`, `shopRating`, `priorLowestPrice`, private `priceHistory`, `isFeatured`, `isActive`, timestamps
- Product create and update Zod schemas
- `offerPrice` must be below `price`, checked by Zod when both are sent and by the model against the stored price on save
- Indexes for public and admin lists, category filters, featured products and search across both names and the description
- `validateRequest` middleware checks body, query and URL params with Zod and gives handlers the parsed values
- Shared schemas: pagination (`page` up to 10,000, `limit` up to 50, default 20) and MongoDB ids
- Bad values such as `?page=abc` and unknown params such as `?price[$ne]=0` return a 400
- Category API: public list, admin create, rename, soft delete, reactivate, and an admin list that includes hidden categories
- Product API: public list with search, category, featured and on-sale filters, public detail by slug, admin create, edit, soft delete, reactivate, and admin list and detail
- Hiding a category hides its products from the public list, detail, search and filters
- Offers store the lowest price of the previous 30 days as `priorLowestPrice`, and must be below it
- `GET /products?onSale=true` (2026-11-21): products with `offerPrice` set and below `price` (`$expr` guard, as the model checks this only in `save()`). Newest first; combines with `q`, `category` and `featured`. Served by the existing `{ isActive, createdAt, _id }` index (the index test covers it), so no new index
- Search, public and admin (2026-11-21): the text index (whole words, word forms) **plus** the start of any word in either name, case-insensitive. Each typed word must start a word; regex characters are escaped. Ranking: whole-word name matches, then name prefixes, then description-only matches; ties newest first. Up to 1,000 text hits and 1,000 prefix hits are ranked in memory, then paged
- Signed Cloudinary uploads: the backend signs, the browser uploads directly, and the API secret never leaves the server
- Image size and format are enforced on product save: each image no product uses yet is looked up in Cloudinary (Admin API, Basic auth). It must be 5 MB or less (`UPLOAD_MAX_BYTES`) and stored as JPG, PNG or WebP. Otherwise the save returns a 400 with `details.images`. Since R-11 (2026-11-14), a rejected file isn't deleted during the request: it's queued for the cleanup job, which deletes it later under its claim and in-use rules. An image that isn't found is only reported. If Cloudinary can't be reached or sends a record without a numeric `bytes` and a text `format`, it returns a 503 `IMAGE_CHECK_UNAVAILABLE` and queues nothing. Editing a product that doesn't exist returns 404 before any image is checked. The signature response also gives the browser `maxFileBytes` and `allowedMimeTypes`. 12 upload tests were added for this on 2026-11-13, so `uploads` went from 10 to 22, all passing locally
- Upload tickets (2026-11-13): `POST /admin/uploads/signature` now signs one file at a server-chosen `public_id` (`products/<uuid>`) and records an `UploadTicket`. Saving a product with that image removed the ticket until R-11 (2026-11-14); now a save only claims it, and the cleanup job settles it
- Abandoned upload cleanup: runs in the API process a minute after start and then hourly, and `npm run cleanup:uploads` runs it once. It deletes only ticketed files left unattached for over 24 hours and never an image a product uses. A MongoDB lease lock prevents overlapping runs; a failed delete keeps its ticket and is retried
- Development catalogue seed: `npm run seed:dev` inserts 14 categories and 100 placeholder products (prices in cents, no images, no ratings). Insert-only by slug, never updates or deletes, and refuses to run in production. Run on the development database on 2026-11-13: 14 categories and 100 products created; a second run skipped all of them
- Product images must be in this store's Cloudinary account and `products` folder
- Images an edit removes are queued as removal tickets and deleted by the cleanup job after a 15-minute grace period, unless a product uses them by then (R-11, 2026-11-14). Nothing is deleted during the edit itself

### Orders
- Login required to order. Guests get a 401 and keep their cart in the browser
- Checkout runs in one MongoDB transaction: checks stock, works out the totals on the server, takes the stock and saves the order, or does none of it
- €20.00 minimum order (`MINIMUM_ORDER_NOT_MET`), €5.00 delivery below €30.00, free from €30.00. Sending a price, fee or total returns a 400
- Sale price is charged when there is one. Each order keeps its own copy of the product name, unit and price
- Unavailable items return a 409 `ITEMS_UNAVAILABLE`, listing each product and how many are left
- Order numbers such as `NG-20261107-0001`, using Malta's date
- Status path enforced in `order.status.ts`. Invalid jumps return a 409 `INVALID_STATUS_TRANSITION`. Cancelling is allowed from `pending` or `confirmed` and returns the stock once
- Every status, delivery date and payment change is logged with who made it. Customers see only each status and its time
- Admin list filters by status and date, and finds an exact order number or phone number. Malta numbers are stored without `+356`
- A delivered order can be marked paid once. COD goes through a `PaymentProvider`, so digital payment can be added later
- 10 placed orders per 15 minutes per IP address. Rejected attempts don't count
- Optional `Idempotency-Key` header on checkout (1 to 255 printable characters, no spaces). Repeating a request with the same key returns the first order instead of placing another, even when the requests arrive at the same time
- The key is saved in the checkout transaction, so it exists only if its order does. A failed checkout leaves the key free to retry. Keys are per user, reusing one for a different cart returns a 422 `IDEMPOTENCY_KEY_REUSED`, and MongoDB deletes them after 24 hours

### Admin stats
- `GET /admin/stats` (admin) returns `totalRevenue`, `ordersToday` and `pendingOrders`
- Revenue is the sum of `total`, in cents, for orders that are delivered or paid. Cancelled and unpaid open orders don't count
- "Today" starts at midnight in Malta, including on the days the clocks change
- The three numbers come from three queries run in parallel. Any query param returns a 400

### Tests and tooling
- 235 automated tests: `orders` (30), `uploads` (39), `upload-cleanup` (31), `dev-seed` (4), `products` (15), `two-factor` (32), `startup-and-email` (3), `auth` (12), `auth-tokens` (10), `catalog-models` (10), `google` (10), `categories` (9), `password-reset` (9), `sessions` (9), `validate` (7) and `hardening` (5). Database tests use a temporary in-memory MongoDB
- The catalog tests fail if a list query scans the whole collection or sorts in memory
- Test-harness limit: the four 2FA race tests hold requests open on purpose and have 30-second timeouts. A test that times out fails, and its pause hook and fake clock are removed. But if a request it holds has stalled, the test process may stay alive until it is stopped, because the shared test client (`tests/auth-test-app.ts`) can't cancel a request yet. Giving its `request()` an `AbortSignal` would fix that.
- Jest and Supertest, run by `npm run test:jest` from `tests/jest/`, with 32 tests:
  - health, readiness, the version header, CORS, malformed JSON and an empty category list
  - a `role` sent at registration, `$` operators in JSON bodies, and Secure cookies in production
  - `request-security` (9): no-store caching, query-free logs, the Origin policy
  - `tampering` (10): forged roles, cookies and tokens, other customers' orders, admin routes as a customer, forged checkout fields, no token in any response body

  `npm test` still runs the node:test suite only
- Jest tests get blank SMTP, Cloudinary and Google values, and a database address that can't connect, before the app loads. Database tests use `startTestDb()` from `tests/jest/helpers/test-db.ts`
- Prettier formatting
- Backend README (`backend/README.md`): committed in `34e2afb` and on `main` since PR #14 (`4f4f260`)

## API So Far

The full verified contract (request fields, errors, rate limits, data lifecycle) is in `backend/API.md`.

All routes are under `/api/v1`.

| Route | Body | Success `data` |
| --- | --- | --- |
| `GET /health` | none | `{ status }` |
| `GET /health/ready` | none | `{ status: "ready" }`, or 503 `DATABASE_UNAVAILABLE` |
| `POST /auth/register` | `username`, `email`, `password` (8+ characters) | `{ user }` (201) |
| `POST /auth/login` | `email`, `password` | `{ user }` or `{ requires2FA: true }` |
| `POST /auth/google` | `credential` | `{ user }` or `{ requires2FA: true }` |
| `POST /auth/refresh` | none (needs the refresh cookie) | `{ user }` |
| `POST /auth/logout` | none | `null` |
| `GET /auth/me` | none (needs the login cookie) | `{ user }` |
| `POST /auth/forgot-password` | `email` | `null`, always 200 |
| `POST /auth/reset-password` | `token`, `password` | `null` |
| `POST /auth/2fa/enable` (login) | none | `null`, emails a code |
| `POST /auth/2fa/verify` (login) | `code` | `{ twoFactorEnabled: true }` |
| `POST /auth/2fa/validate` | `code` (needs the pending cookie) | `{ user }` |
| `POST /auth/2fa/disable/request` (login) | none | `null`, emails a code |
| `POST /auth/2fa/disable` (login) | `code` | `{ twoFactorEnabled: false }` |
| `GET /categories?page=&limit=` | none | `{ items, pagination }` |
| `POST /categories` (admin) | `name` | `{ category }` (201) |
| `PATCH /categories/:id` (admin) | `name` and/or `isActive` | `{ category }` |
| `DELETE /categories/:id` (admin) | none | `null` |
| `GET /admin/categories?page=&limit=` (admin) | none | `{ items, pagination }` |
| `GET /products?page=&limit=&q=&category=&featured=true` | none | `{ items, pagination }` |
| `GET /products/:slug` | none | `{ product }` |
| `POST /products` (admin) | see `product.schema.ts` | `{ product }` (201) |
| `PATCH /products/:id` (admin) | any product fields | `{ product }` |
| `DELETE /products/:id` (admin) | none | `null` |
| `GET /admin/products?page=&limit=&q=&category=&isActive=` (admin) | none | `{ items, pagination }` |
| `GET /admin/products/:id` (admin) | none | `{ product }` |
| `POST /admin/uploads/signature` (admin) | none | `{ uploadUrl, apiKey, timestamp, publicId, allowedFormats, allowedMimeTypes, maxFileBytes, signature }`: one file, at the server-chosen `publicId` |
| `POST /orders` (login) | `items[]` of `{ productId, qty }`, `delivery` of `{ name, phone, address, locality, note? }`. Optional `Idempotency-Key` header | `{ order }` (201), the same order again for a repeated key |
| `GET /orders/mine?page=&limit=` (login) | none | `{ items, pagination }` |
| `GET /orders/:id` (login, own orders only) | none | `{ order }` |
| `GET /admin/orders?page=&limit=&status=&from=&to=&q=` (admin) | none, `from` and `to` are ISO date-times with an offset | `{ items, pagination }` |
| `GET /admin/orders/:id` (admin) | none | `{ order }` |
| `PATCH /admin/orders/:id/status` (admin) | `status`, `note?` | `{ order }` |
| `PATCH /admin/orders/:id/delivery-date` (admin) | `estimatedDeliveryDate` (`YYYY-MM-DD` or `null`) | `{ order }` |
| `PATCH /admin/orders/:id/payment` (admin) | `paymentStatus: "paid"` | `{ order }` |
| `GET /admin/stats` (admin) | none | `{ totalRevenue, ordersToday, pendingOrders }`, revenue in cents |

`user` is `{ id, username, email, role, twoFactorEnabled }`. A public category is `{ _id, name, slug }`, and admins also get `isActive`.

`pagination` is `{ page, limit, total, totalPages }`.

Success: `{ success: true, data }`

Error: `{ success: false, error: { code, message, details } }`

## Problems Fixed

- Security, 2026-11-13 (`documentV1/SECURITY_AUDIT.md`):
  - S-01: API responses could be cached by browsers or proxies. Every response is now `Cache-Control: no-store`
  - S-03: image ids with `..` could point outside `products/`. Ids are now `products/<one safe name>`, and the url must be exactly that file
  - S-05: request and error logs included query strings, which held phone numbers. They now log the path only
  - S-04: other origins could send body-less POSTs. Writes with a foreign or `null` `Origin` now get a 403
  - S-07: upload signatures had no own rate limit. They now allow 60 per 15 minutes per IP
  - S-09: `/health` revealed uptime. It now returns only `status`
- Code review fixes, 2026-11-14:
  - an upload signature could re-upload over an image already checked. `overwrite=false` is now signed
  - an unparseable image URL returned a 500. It now returns a 400
  - added the missing `images.publicId` index
  - the cleanup lock now outlasts a worst-case run
  - a failure removing tickets after a save no longer fails the request
  - CORS and the Origin check share one `CLIENT_ORIGIN`
  - the seed's expected count now comes from its data
- Upload cleanup race and retries, 2026-11-14:
  - R-3: a product save already past its image check could lose the image to the hourly cleanup. Saves now claim their images' tickets first, the cleanup claims each ticket atomically, and a save meeting a ticket being deleted gets 409 `UPLOAD_EXPIRED`
  - R-5: a delete that kept failing blocked newer tickets. Failures now back off (1 h doubling to 24 h) and are skipped until due
  - the lock is now renewed after every file, and a run that loses it stops
  - a database error on one ticket no longer aborts the whole run
  - the "free or expired lease" rule now lives in one place; ticket claim and release are `upload.service` helpers
  - an edit that doesn't send images no longer writes to tickets
- R-11, 2026-11-14 (after code review): removing an image in an edit deleted it straight away, outside the ticket system, so a product being saved at that moment with the same image could keep a broken link. Removals are now queued as tickets before the save and deleted by the cleanup job under the same claim, recheck and retry rules. Images already on products get no tickets (no backfill)
  - files rejected by the size or format check are queued the same way, so nothing is deleted outside the cleanup any more
  - tickets are no longer deleted when a save succeeds. Only the cleanup settles them, after checking whether a product uses the image
  - a stale edit of a product's images (Mongoose `VersionError`) now gets 409 `CONFLICT` instead of 500
  - a successful Cloudinary delete followed by a database error is no longer backed off as a Cloudinary failure
  - final review, defect 1 (2026-11-14): a removal queued while a cleanup worker held that image's ticket could be deleted by the worker's older "still in use" decision, leaving the file untracked. Tickets now carry a `rev` that `queueImageRemoval` increments, and the worker only writes while `rev` is unchanged. Older tickets without `rev` still match
    - code review of that fix: a worker whose write misses now gives its claim back (when it found the image in use, or skipped the delete), so saves of the image aren't refused for up to 10 minutes. After a failed delete it keeps the claim instead (see below). A superseded ticket no longer counts as `inUse`, and a re-queued removal's schedule isn't overwritten by a failed-delete back-off. The ticket model comment is corrected
    - final hardening (2026-11-14): right before deleting, the worker re-takes its claim in one atomic write, which succeeds only if the claim never lapsed, no save has claimed the image and no edit re-queued it. A worker that stalls after its in-use check now stops instead of deleting. `queueImageRemoval` keeps a later retry back-off instead of resetting it to 15 minutes (`$max`)
    - a failed delete now keeps the worker's claim until it expires (10 minutes) instead of releasing it, because after a timeout or an unreadable answer Cloudinary may still carry the delete out. Saves of that file get 409 meanwhile; retries are unaffected (back-off starts at 1 hour)
- R-14, 2026-11-15 (test first): `claimUploadTickets` claims, then checks, in two calls. A worker that gave its claim back between them (after its own claim lapsed) left the ticket with neither a worker claim nor a save claim, and the save went ahead, so a second worker could delete the image before the product was stored. The check now refuses the save (409 `UPLOAD_EXPIRED`) unless every ticket holds a live save claim and no live worker claim. The regression test failed with "Missing expected rejection" before the fix and passes after it
  - three more cleanup tests, each checked against a copy with its guard disabled: the "claim still in the future" part of the pre-delete check on its own (the only one of the 31 cleanup tests that catches its removal); a failed delete's retry only falls due after the renewed claim expires; and the pre-delete check really extends the claim, so a save past the original expiry is still refused
  - final `/code-review` (2026-11-15): no new data-integrity defect. The comment above `assertImagesAllowed` is corrected (rejected files are queued, not deleted). A reported concurrent-edit image loss was disproved: an unchanged `images` list isn't written, and a changed one from a stale copy gets `VersionError` (409). Remaining items are in Known Limits and `SECURITY_AUDIT.md` §9a
- The server claimed to be running when its port was already taken. It now stops with an error.
- Broken JSON and oversized requests returned 500. They now return 400 and 413. Since 2026-11-13 a Jest test also checks the standard error envelope for broken JSON.
- A double click or network retry on checkout placed two orders. A repeated `Idempotency-Key` now returns the first order.
- Database validation errors returned 500. They now return 400.
- `.env.example` was in the wrong folder.
- Production could silently fall back to a localhost frontend address. `CLIENT_URL` is now required there.
- Removed the unused `asyncHandler` helper and the unused `pino-pretty` package.
- Validation errors about the whole input, such as an unknown param, came back with empty `details`. They now appear under `details._form`.
- Database validation errors gave no reason. They now list the message for each field in `details`.
- Security: the admin seed could turn an attacker's existing customer login into admin. It now refuses customer emails.
- Security: logout and password resets didn't cancel login tokens. They now do, including for accounts created before this fix.
- Security: `trust proxy` was fixed at 1, so on a direct connection a fake `X-Forwarded-For` header dodged the login limit. It's now set per host.
- Security: the seed accepted short admin passwords. It now requires 12 or more characters.
- Security: only login and register were rate limited. The whole API now has a general limit.
- Security: passwords could be guessed from many IP addresses. Each account now has its own limit on failed logins.
- Security (A-01, 2026-11-15, production-readiness audit): logging in again a minute later sent a new 2FA code with its wrong-guess count reset, so someone with the password got about 4 guesses a minute instead of 5 per 15-minute lock. Guesses are now limited per account: at most 5 in a fixed 15-minute window (new `twoFactorWindowStart` field) that opens at the first counted guess. Each guess is counted in one atomic write; the lock after a 5th wrong guess and the reset after a correct one are separate writes. A new code doesn't touch the count or the window; only the window ending or a correct code starts it again. No code is sent while the window's 5 guesses are used up, so a lock that was never written (a crash between counting and locking) acts as a lock and ends with the window instead of sending codes that can't be used. The lock written by a fifth wrong guess now applies only while that guess's code is still stored, so it can't cancel a code sent after the window ended, or lock an owner whose correct guess logged in at the same moment. 18 regression tests: the lock and resend, the fixed window (moved on with a faked clock, only `Date`), its exact 15-minute boundary, a window ending before the lock, recovery after the window and after the lock, the reset after a correct code, the 2FA-on and 2FA-off flows, the stored count, an interrupted lock, an account from before the window field, guesses at an expired code, parallel wrong guesses either side of a new code, and four races between a guess and a login or another guess. Existing accounts need no migration: a missing window counts as ended. Verified on 2026-11-15 (235 node:test and 32 Jest tests, repeated 2FA runs, mutation checks; the final review found no application defect). Review follow-ups on 2026-11-16 made three tests stricter: the owner race checks the cleared count and window, the parallel bursts check the count, and the expired code checks the exact error. Each new check was shown to fail against a broken guard, and the source was then restored byte for byte. Re-verified on 2026-11-16: 235 node:test and 32 Jest tests, the 2FA file 3 times in a row, tsc, Prettier, build, and `npm audit --omit=dev` (0). Committed as `e18e27a` and merged into `main` in PR #14 (`4f4f260`) on 2026-11-16; CI passed on the PR and on `main`
- Security: `12345678` and `password` were accepted. Common passwords are now rejected.
- Security: a server missing `NODE_ENV` ran with production protections off. It now refuses to start.
- Security: the API read HTML form posts, which any site can send. It now reads JSON only.
- A failed unique index was silent, which let three accounts share one email. The server now refuses to start and logs why.
- A mail server that stopped answering left 2FA login waiting. Email now times out after 10 to 20 seconds, and login returns a 503.
- The 10 KB body limit rejected long Nepali descriptions. It's now 32 KB, which fits the largest valid product.
- CI (2026-11-16, PR #14): the production-cookies Jest test didn't set `SMTP_PORT` and passed locally only because `backend/.env` supplied it, so it failed in CI, which has no `.env`. Fixed in `deba14c`, then checked with `.env` blocked (`DOTENV_CONFIG_PATH=/nonexistent/.env npm run test:jest`: 6/6 suites, 32/32 tests). Jest still reads `backend/.env` for variables the tests don't set, so a local pass can hide a missing value.

## Decisions

| Decision | Reason |
| --- | --- |
| Register takes `username`, `email` and `password`; login takes `email` and `password` | Simpler signup. Checkout will collect the phone number (FR-9) |
| Usernames don't have to be unique | Login uses email |
| Envalid for environment checks, bcryptjs for hashing | Already in the code; bcryptjs needs no native build |
| Site and API will share a parent domain | Next.js route protection can't otherwise read the login cookie |
| No ESLint on the backend for now | `typescript-eslint` doesn't support TypeScript 7 yet |
| Backend developer only changes `backend/` code | The frontend belongs to the frontend developer |
| `backend/README.md` stays out of commits for now; `backend/PROGRESS.md` is committed from Phase 4 on | The backend developer's choice |
| `PROGRESS.md` is updated after every feature, bug fix or structural decision | Keeps this file current without reminders |
| Products have `nameEn` and `nameNp`, with the slug built from `nameEn` | Bilingual names for customers, with clean English URLs |
| `price` is the regular price and `offerPrice` is the lower sale price | A single optional field covers offers |
| `shopRating` is set by the admin, with no customer reviews in v1 | Full reviews are out of v1 scope. Renamed from `averageRating`, because "average" implies customer reviews |
| Product slugs don't change on rename | Keeps bookmarks and Google links working. A second product with the same `nameEn` gets a 409 |
| Offers reference `priorLowestPrice`, calculated by the server | EU Omnibus Directive: reductions must reference the lowest price of the previous 30 days |
| Changes to `price` or `offerPrice` must go through `doc.save()` | The offer price rule compares against the stored price and only runs on save |
| Signed direct uploads to Cloudinary, using Node's `crypto` and `fetch` with no extra package | Replaces the Multer plan. Files never pass through the API, and the signing is only a few lines |
| Product images must be HTTPS images in this store's Cloudinary account and `products` folder | A product can't point at another site, and deletes can't reach other files |
| Product images are stored as `{ url, publicId }` | Cloudinary needs the id to delete a replaced image |
| Search uses one MongoDB text index, with names ranked above descriptions | A collection can only have one text index |
| Google login verifies the sign-in button's credential with `google-auth-library`, with no Passport | Fewer packages and no server sessions |
| 2FA login uses an httpOnly pending cookie, not `userId` in the response | A code alone can't log in, and no internal ID is exposed |
| The reset token goes in the JSON body, not the URL | Request logs record URLs |
| Google sign-in removes the password and sessions of an unverified customer account | Stops takeover by someone who registered the victim's email first |
| Google login also requires 2FA when it's on | All logins go through one function, so none can skip it |
| `POST /auth/2fa/disable/request` and `/disable` added | Users could otherwise never turn 2FA off |
| Reuse of a replaced refresh token ends all of the user's sessions, not one group | Stronger, and needs no extra field |
| Refresh extends the session by 7 days each time | Active customers stay logged in; idle sessions end after 7 days |
| Failed logins lock an account for up to 15 minutes | Stops guessing from many IP addresses. An attacker can briefly block the real owner, which is the accepted trade-off |
| Registration still says when an email is taken (audit finding 11) | Hiding it properly needs email verification, which isn't in v1 |
| Logging out ends sessions on every device | One `tokenVersion` per user is the smallest way to make tokens cancellable |
| Hiding a category hides its products publicly, without changing them | Customers shouldn't reach products from a hidden category, and reactivating restores everything as it was |
| A category's slug always follows its name | The slug's unique index then also stops two categories sharing a name |
| Admin lists use separate `/admin/...` routes | Public routes stay simple and can't leak hidden items |
| Query schemas reject unknown params instead of ignoring them | Express 5 reads `?page[$gt]=1` as a literal key, so a lenient schema would silently ignore it |
| Handlers read parsed values from `req.query` | Express 5's `req.query` can't be assigned to, so the middleware replaces it with `Object.defineProperty` |
| Ordering requires login, `Order.user` is required, and there's no `GET /orders/track` | Developer's decision for v1. Customers track orders through `GET /orders/:id` |
| €20.00 minimum, €5.00 delivery below €30.00, free from €30.00, all of Malta | Client's final rules. The amounts are constants in `order.service.ts` |
| The order number counter runs outside the checkout transaction | Parallel orders don't conflict on one row. A failed checkout can leave a gap in the numbers |
| Order items also store `unitSnapshot`, and `nameSnapshot` is the English name | The unit says what size was bought and can change later |
| Jest and Supertest added alongside the node:test suite, not replacing it | The developer's choice. The 147 existing tests keep working, and new tests can use either runner |
| CORS lists its allowed request headers: `Content-Type`, `Authorization` and `Idempotency-Key` | Without a list, the `cors` package echoes back any header the browser asks for. `Authorization` is unused, because login uses cookies, but it's listed at the developer's request |
| Writes with an `Origin` header must come from `CLIENT_URL`; writes without one are allowed | CSRF defence on top of SameSite and JSON-only bodies. Browsers always send `Origin` on writes, and clients without one (curl, servers) can't carry a user's cookies |
| Every API response is `Cache-Control: no-store` | Responses can hold personal or admin data, and the API serves nothing worth caching |
| Image size and format are checked on product save through Cloudinary's Admin API, not in the signature | Cloudinary's docs say signatures and upload presets can't limit file size. Checking the stored file uses Cloudinary's own size and format, not the file name |
| Uploads are signed per file at a server-chosen `public_id`, with an `UploadTicket` | Only then can the backend tell which Cloudinary files it issued and which were abandoned. A broad folder sweep could delete client images |
| Upload tickets have no TTL index; the cleanup job deletes them after the file | A TTL index could remove a ticket before its file, losing track of the file for good |
| The cleanup runs inside the API process with a MongoDB lease lock | No new dependency or extra service. The lock keeps runs from overlapping even with several instances |
| Images removed in an edit are queued as tickets, not deleted during the edit | The cleanup's claim and in-use recheck then cover them too, deletes are retried, and a crash can't lose a deletion. No tickets are created for images that are only attached, so there's no backfill or guessed ownership |
| The development seed has no images, and inserts only | The validator accepts only real images in our Cloudinary account, and invented URLs would be misleading. Inserting only means it can never overwrite or delete real data |
| `.gitignore` ignores `.env*` except `.env.example` | Any new `.env.something` file is safe by default |
| Frontend progress is tracked in `FRONTEND_PROGRESS.md` at the repo root | The backend developer records the frontend's status there without editing `frontend/` |
| Jest strips TypeScript with SWC, not ts-jest | ts-jest needs TypeScript below 7 |
| `test:jest` runs Node with `--experimental-vm-modules` | MongoDB driver 7.8 loads `os` with a dynamic `import()`, which Jest blocks otherwise, so every connection failed |
| The `Idempotency-Key` is saved inside the checkout transaction, with a unique index on user and key | Checking for the key before creating the order would still let two requests at the same moment both get through. The unique index makes the second one roll back, including its stock change |
| A repeated key returns the order as it is now, not a stored copy of the first response | A double click gets the same result either way, and a later retry shouldn't show an out-of-date status |
| The admin list searches exact order numbers and phone numbers | Both use an index and stay fast on large lists |
| Revenue counts orders that are delivered or paid, and "today" follows Malta's calendar | Developer's rule for FR-18. Under COD only a delivered order can be paid, so today this equals delivered orders. Order numbers already use Malta's date |
| Stats live in the orders module, mounted at `/admin/stats` | They only read orders, so a separate module would add files without adding anything |

## Still To Do

### Customer order editing and cancellation
- [x] Within **60 minutes** of placing the order, and only while it is **`pending`**, a customer may change quantities, remove items, cancel, and correct the order's phone, address and locality. Done 2026-11-22, with backend enforcement, transactions and 16 tests.
- [ ] Owner to confirm: an edited line keeps its checkout price (current behaviour). The alternative is re-pricing at today's price.

### Client catalogue follow-ups (2026-11-22)
- [ ] Client to confirm: prices for the 21 rows without one (3 dry goods, and 18 fresh items at the daily market rate).
- [ ] Client to confirm: pack sizes for 8 products imported as `1 item`.
- [ ] Client to confirm: whether GOLD STAR is rice (filed under Dried Pantry Goods).
- [ ] Client to confirm: Nepali names (currently the original English text).
- [ ] Client to confirm: real stock (currently a placeholder of 20).
- [ ] Decide how to resolve the slug conflict: the client's SUNFLOWER OIL 1 L can't be added while the generated "Sunflower Oil 1 L" exists. Options: hide or rename the generated one (owner approval needed).
- [ ] Legal: alcohol (41 client products hidden, plus 10 generated ones still visible) needs the age-verification decision; tobacco (4 rows) is excluded pending review.
- [ ] Toward 1,000 products: 360 now (200 generated + 160 client), so 640 more. Not generated yet, as instructed.

### Local development database (2026-11-22)
- [x] Running stack switched to `malta_dev` (backend `dev:local` on :4000, `frontend/.env.local`). Done 2026-11-22.
- [ ] `malta_dev` holds 3 synthetic test accounts (`persist-…@example.test`) and their 3 test orders (NG-20261122-0002 to 0004), which hold a little stock. They can be cancelled from the admin page; nothing was deleted.
- [ ] Malta's `mongod` doesn't start with Windows. Optional: a scheduled task or a service. A service needs an Administrator.
- [ ] A-07 is covered for the `*:local` scripts by `LOCAL_DB_ONLY`. The plain `seed:dev` still checks only `NODE_ENV`, so the A-07 plan stays open for it.

### Admin access and password reset (2026-11-22)
Details in `FRONTEND_PROGRESS.md` → Password Reset, Admin Access and UX Polish.
- [x] Admin login and redirects browser-checked: visitor to `/login?next=…`, admin to `/admin`, customer to `/` and 403 from the API, reload keeps the session. Done 2026-11-22.
- [ ] Not browser-checked yet: an expired admin session returning to its page. The API side is covered (expired token gives 401) and `loginPath` has unit tests.
- [x] Password reset traced and tested end to end with synthetic accounts. Backend: no defect (API checks, and 9 of 9 in `tests/password-reset.test.ts`). The frontend dead end for expired or used links is fixed. Done 2026-11-22.
- [x] Real email delivery: Gmail through `backend/.env.gmail.local`, and Mailpit locally. Done 2026-11-27 (see Where We Are). The owner-reported reset isn't in the backend log, and Claude's synthetic Gmail test wasn't completed.
- [ ] Cleanup (owner's decision): the Gmail App Password is in `backend/.env`, `backend/.env.gmail.local` and the recovery copy. Revoke any unused App Password. The scratchpad holds test-account passwords, an env-file backup and three spent tokens.
- [ ] Production email: a sender on the shop's own domain or a transactional service. Consumer Gmail allows about 500 recipients a day. `CLIENT_URL` must be the production domain, so reset links don't point at localhost.

### A-01 follow-up (final review, 2026-11-15)
None of these are application defects. All are done and committed in `e18e27a`, except the separate test-harness task.
- [x] The owner-race test now also checks that the correct code cleared the count and the window, and that the next login gets a working code: done 2026-11-16
- [x] Known Limits overstated how the owner is alerted after a successful verification: corrected 2026-11-16
- [x] The parallel-bursts test checks the count (4) after its first burst, so lost updates can't pass: done 2026-11-16
- [x] The expired-code test sends the right but expired code and checks the exact error (`VALIDATION_ERROR`, "Invalid or expired code"): done 2026-11-16
- [ ] Separate task: a stalled request in a race test can keep the test process alive. The shared test client (`tests/auth-test-app.ts`) needs request cancellation, and CI needs `timeout-minutes`
- [x] The owner-race abort listener uses `{ once: true }`, and its comment says node:test aborts the signal whenever a test ends (checked on Node 22.23.5): done 2026-11-16
- [x] The over-width A-01 comments (test line 603, service line 20) were rewrapped to 100 characters: done 2026-11-16
- [x] The Known Limits reference to R-13 didn't say where R-13 is defined: corrected 2026-11-16

### Production-readiness audit follow-ups (2026-11-15)
Findings, plans and status are in `documentV1/SECURITY_AUDIT.md` §11. Nothing below is started.
- [ ] A-07: the development seed must confirm the target database (plan ready, needs approval)
- [ ] A-04: delivery-date and payment updates in a transaction (plan ready, needs approval)
- [ ] 2FA API feedback: `codeSent` and `retryAfterSeconds` on login, Google login and the 2FA on/off requests. The plan is ready, but the JSON needs agreeing with the frontend developer first
- [ ] A-02, A-03, A-05, A-06, A-08: small logging, shutdown and configuration items

### Decisions needed from the client
- [ ] At most two active unpaid orders per customer? Today only checkout's 10 orders per 15 minutes per IP limits how much stock unpaid orders can hold. Not implemented
- [ ] Newsletter: the frontend footer has a sign-up field, but the backend has no endpoint and stores no consent. Before collecting emails, decide whether to offer it and how consent is recorded (GDPR)
- [ ] GDPR retention: orders keep names, phone numbers and addresses with no time limit, and there's no data export or deletion. A retention period and process are needed (see Legal checks below)
- [ ] Google sign-in: ship it after a real test, or switch it off. `GOOGLE_CLIENT_ID` is required in production today even if it isn't used (A-08)
- [x] **`GET /products?onSale=true`: approved and built on 2026-11-21** (uncommitted). It differs from the 2026-11-18 proposal below in two ways:
  - It uses `offerPrice: { $ne: null }` instead of `$type`, because of Mongoose's filter types.
  - It adds no partial index. The existing newest-first index serves the query without an in-memory sort, as the index test proves; at this catalogue size that is enough.

  The frontend now shows the offers on the home page, and `/offers` redirects there. The original proposal, for the record:
  - **Filter:** `isActive: true`, `offerPrice: { $type: "number" }`, plus `$expr: { $lt: ["$offerPrice", "$price"] }` as a guard. The model already refuses an offer that isn't below the price, but only in `save()`.
  - **Index:** `{ isActive: 1, createdAt: -1, _id: -1 }` with `partialFilterExpression: { offerPrice: { $type: "number" } }`, so the query only scans products on offer. It also works with the category filter, as products are few.
  - **Behaviour:** paginated and newest first like `GET /products`, combinable with `category` and `q`. It's additive: no existing response changes.
  - **Tests:** an expired offer (set to `null`) isn't listed; hidden products and hidden categories aren't listed; it combines with `category`; and the catalogue test that refuses an in-memory sort or a collection scan covers the new index.
  - **Frontend (then):** `/offers` showed "Offers are coming soon" until this shipped.
- [ ] `backend/API.md` doesn't mention the 60-second wait between 2FA codes (`RESEND_MS` in `two-factor.service.ts`): logging in again within a minute sends no new code and says nothing. Found by the frontend integration tests on 2026-11-18. It belongs with the planned 2FA API feedback (`codeSent`, `retryAfterSeconds`)
- [ ] Bulk catalogue import: on 2026-11-15 the client asked to load about 1,000 products. A spreadsheet (Excel or CSV) was recommended over PDF. This is a future requirement and nothing is designed or built yet. The development seed (`npm run seed:dev`) is for placeholder data only, not client imports

### Auth upgrade
- [ ] Create a free Google OAuth client ID and set `GOOGLE_CLIENT_ID` in `.env`
- [x] Set up Gmail SMTP with an app password and set the `SMTP_*` values in `.env` (real emails tested on 2026-11-07)
- [ ] Check `MAIL_FROM` in `.env`: it doesn't match `SMTP_USER`, and Gmail may replace it
- [x] Try a real reset email and a real 2FA code
- [ ] Try a real Google sign-in

### Phase 3
- [ ] Test the category and product routes in Postman (PR #6 is already merged)

### Whole-repo audit (still open)
- [ ] Must fix, frontend: fake testimonials (1), made-up contact details and offers (5), blank admin pages (6), no login link or phone menu (7)
- [x] No Secure cookie test (11): `tests/jest/production-cookies.test.ts` added on 2026-11-13
- [x] `.gitignore` misses `.env.production` (8): `.env.production` and `.env.test` added on 2026-11-13
- [x] No CI (10): `.github/workflows/ci.yml` added on 2026-11-13. It runs the backend type check, `npm test`, `npm run test:jest`, and the frontend lint and build, with no secrets and with actions pinned to commit SHAs. Each command passed locally on 2026-11-13. The workflow itself hasn't run on GitHub yet
- [ ] Should fix, backend and repo: `ADMIN_PASSWORD` and the `test` database in `.env` (12), small leftovers (17)
- [ ] Should fix, frontend: dead links (13), product shape doesn't match the API (14), ESLint error (15), unplanned placeholder features (16)
- [ ] Nice to have: reject a trailing slash in `CLIENT_URL` (18), return 409 for parallel product edits (19), fix drifted docs (20)

### Setup
- [ ] Add a database name to `MONGODB_URI` in `.env` if not done yet. Without one, data goes into MongoDB's default `test` database

### Phase 4
- [x] Merge PR #8
- [x] Seed 100 placeholder products: `npm run seed:dev`, run on the development database on 2026-11-13
- [ ] Have a native speaker check the Nepali product names in `src/scripts/dev-catalog/catalog-data.ts`
- [ ] Before selling alcohol or energy drinks: confirm Malta's age-verification and labelling rules. The product model has no age-restriction field yet

### Before later phases
- [x] Phase 6: build `GET /admin/stats` (FR-18)
- [ ] Try `GET /admin/stats` in Postman against Atlas
- [ ] Frontend: get written design approval, as `documentV1/rules.md` requires

### Legal checks before launch (confirm with a Maltese adviser)
- [ ] Food information before purchase (ingredients, allergens, net quantity): no structured product fields exist yet
- [ ] Unit prices such as price per kg: `unit` is free text, so they can't be calculated yet
- [ ] Privacy policy and GDPR handling of customer accounts, including Google login and sending email through an outside provider
- [ ] Terms, returns and withdrawal wording for online sales

### Before launch
- [ ] Before first production start: `npm run db:indexes -- --apply --database=<name>`  (creates the notifications indexes; the script comes with the uncommitted index-safety work)
- [ ] Buy the domain and hosting, and host the API on a subdomain such as `api.yourdomain.com`
- [ ] Security audit 9: create a separate production database, database user and secrets, set only on the hosting server. `backend/.env` syncs to OneDrive, so keep only development values in it
- [ ] Set `NODE_ENV=production`, `MONGODB_URI`, a new `JWT_SECRET`, a new `TWO_FACTOR_SECRET`, `CLIENT_URL`, `COOKIE_DOMAIN`, `TRUST_PROXY_HOPS`, `GOOGLE_CLIENT_ID`, `SMTP_*`, `MAIL_FROM` and `CLOUDINARY_*` on the server
- [ ] Add the live site's address to the Google OAuth client's allowed origins
- [ ] Allow the server's IP address in Atlas Network Access
- [ ] Production operations (planned, not started): automatic restarts, monitoring and alerts, database backups with a tested restore, deployment rollback, DNS recovery, customer-facing outage handling and incident response. The checklist is in `documentV1/architecture.md` §8 → Production operations

## Known Limits

- Search prefix matching (2026-11-21) can't use an index: each search with `q` reads every product the other filters allow, once for the prefix match. Fine for a few thousand products; past that, consider a separate lowercase name-words field with an index.
- A search ranks at most 1,000 whole-word and 1,000 prefix matches. Beyond that, `total` stops growing and later matches aren't reachable by paging. The bulk import of about 1,000 products stays within it.
- Search has no typo correction: "rcie" finds nothing.
- `shopRating` is typed in by the admin and doesn't come from customer reviews. The frontend must label it as the shop's own rating, with no review counts.
- An image uploaded but never saved to a product is deleted by the cleanup job after 24 hours. Files uploaded before upload tickets existed (2026-11-13) have no ticket, so they are never cleaned up automatically.
- Cloudinary can't limit file size at upload time, because neither a signature nor an upload preset supports it. So an oversized file is stored until the product save rejects it and the cleanup job deletes it from its removal ticket, and a file uploaded but never saved still stays, as before. Cloudinary's own plan limit is the hard upper bound.
- A worker that stalls more than 10 minutes *after* its last claim check, while its delete request is already on its way to Cloudinary, can still delete a file a save claimed in that window. Nothing can be checked between sending the request and Cloudinary acting on it, and Cloudinary has no conditional delete. A request that times out on our side may still be carried out by Cloudinary later; the claim is kept for 10 minutes after a failure to cover that, but a delete Cloudinary carries out even later is not covered.
- A removed image waits 15 minutes before it can be deleted, on the assumption that no product save runs longer than that. Saves take seconds, because the Cloudinary check times out after 10 seconds.
- A ticket whose file can't be deleted is retried daily for as long as it fails.
- Parallel edits of a product's price or stock can still overwrite each other, because only array fields such as `images` are versioned (audit item 19). A stale edit of `images` is refused with 409.
- A save is refused with 409 `UPLOAD_EXPIRED` while a cleanup worker holds that image's claim, even when the image is already in use: for milliseconds while the worker checks the image, and for up to 10 minutes after a failed Cloudinary delete. The second case is deliberate, because the delete may still go through.
- Since the R-14 fix (2026-11-15), a save is also refused with 409 `UPLOAD_EXPIRED` if a ticket for one of its images is created in the milliseconds between its claim and its check, for example by an edit removing the same image from another product at that moment. Nothing is lost, and retrying the save works. Accepted as a rare edge case rather than weakening the R-14 guarantee.
- The cleanup only runs when Cloudinary credentials are set. Without them, images that edits remove are still queued as tickets, which build up until credentials are added; the first run then works through them, still skipping any image a product uses.
- A worker stalled past the job lock's 10-minute lease can run alongside a newer worker. Per-ticket claims still stop both from handling the same ticket.
- The cleanup's claim query uses the `createdAt` index only. Fine at this shop's size; add a compound index if tickets ever number in the tens of thousands.
- Ticket claims compare timestamps written by whichever server set them. With several API instances, their clocks must agree to within a few minutes (NTP), or one instance could treat another's claim as expired. Today there's one instance. It never blocks other tickets, but nothing alerts on it except the `partial` status in the logs.
- 2FA guesses are limited to 5 per account in a fixed 15-minute window (A-01). Accepted edge behaviour:
  - Bursts at a window boundary. This is an edge case, not the normal rate: normally at most 5 guesses are counted per 15-minute window, and the 5th wrong one locks new codes for 15 minutes. A window opens at its first counted guess, so only its 2nd to 5th guesses can fall just before it ends.
    - Within seconds of a boundary, without a race: up to 8 guesses. That's the 2nd to 4th of the earlier window (no lock yet) and 5 at the start of the next.
    - Within seconds of a boundary, with a race: up to 9. A 5th guess is counted just before the window ends, and its lock hasn't taken effect when the next window opens. Either its lock write is delayed (more guesses on the same code count in the new window), or a new code replaces the guessed one first, and then that lock isn't written at all. The lock only applies while the guessed code is still stored, and a new code can only be sent once the window has ended.
    - Counting the guess that opened the earlier window: up to 9 (no race) or 10 (race) within roughly 15 minutes.
    - Each window still counts at most 5, so over time the rate stays at about 5 guesses per 15 minutes.
  - Someone who has the password shares the owner's limit and can use it up, so the owner may get fewer tries or a lock. That is the same trade-off as the failed-login lockout; the fix is a new password.
  - A correct code starts the count and the window again. That covers the owner finishing a 2FA login, or turning 2FA on or off. So a mistyped code doesn't count against the owner's next login. The trade-off: someone who also has the password isn't held to 5 guesses per 15 minutes across the owner's successful verifications. After each one, that person can get a fresh window of up to 5 guesses. It only happens as often as the owner verifies, each guess has a 1-in-a-million chance, and a new password ends it. The owner isn't always alerted: someone who logs in during the owner's own 60-second resend wait guesses the owner's current code, and no extra email is sent.
  - While codes are held back (resend wait, lock or used-up guesses), login still answers `requires2FA` and the 2FA-on/off requests still say a code was emailed, but no email is sent. The API doesn't yet say why (a separate, frontend-compatible change is proposed).
  - If sending the email fails, the handler clears `twoFactorNextCodeAt` without checking it, which can shorten a lock written meanwhile; the window still allows at most 5 guesses per 15 minutes. Behaviour unchanged on purpose.
  - Accounts that were mid-2FA when the window field was deployed get one fresh window at their next guess.
  - Windows and locks use each server's clock, like the ticket claims above (R-13 in `documentV1/SECURITY_AUDIT.md`).
- Password reset and 2FA codes both go to the same inbox, so someone who controls that email can pass both. Authenticator apps would be stronger.
- Logging out ends the user's sessions on every device.
- Password reset links are logged by the frontend's server if it logs URLs, and the reset page should send no referrer.
- Next.js server rendering sends catalog requests from one server IP, so a busy store could reach the 300 per minute limit. Watch this after launch.
- Rate limit counts are kept in the server's memory, so they reset on restart and need a shared store if the API ever runs on more than one server.
- Checkout needs MongoDB transactions, so it fails on a plain local `mongod`. Atlas and the tests support them.
- A double submit is only caught when the frontend sends an `Idempotency-Key`: one new UUID per checkout attempt, reused for retries of that attempt. Without the header, two submits still create two orders.
- Repeated requests with the same key still count toward the 10 orders per 15 minutes limit.
- The browser can't read `X-API-Version`, because CORS doesn't expose it. Add `exposedHeaders` if the frontend ever needs it.
- Checkout charges the current price, so a price change after adding to the cart changes the total. The frontend should show the returned total.
- An admin saving a product's `stock` overwrites the number, so a sale made while the form was open is lost (audit finding 19).
- The revenue total reads every order, because `paymentStatus` has no index, and the `$or` needs both sides indexed to avoid a full scan. That's fine for a small shop. If the dashboard gets slow, add a `paymentStatus` index or keep a running total.
