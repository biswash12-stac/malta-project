# Backend and Frontend Gap Analysis

Updated: 2026-11-18 (Part A). First written: 2026-11-13 (Part B). Audit only: no application code was changed.

**How to read this document:**
- **Part A** is the current state, at `origin/main` `007911a`. Where Part A and Part B disagree, Part A wins.
- **Part B** is the 2026-11-13 assessment, kept unchanged for its history. Its per-feature action steps (FE-1 to FE-13, B-3 to B-9, the task lists) are still the right steps. Its statuses, its "live facts" and some line numbers are out of date.

---

# Part A: Current assessment (2026-11-18)

## A1. What was reviewed

**Code state:**
- Reviewed commit: `origin/main` at `007911a` (the PR #15 merge, 2026-11-18).
- The local checkout is branch `docs/record-pr14-merge` at `4f4f260`, 2 commits behind `origin/main`. It wasn't pulled, so the working tree stayed untouched. `main` was read with `git show`, `git grep` and `git diff` against `origin/main` instead.
- Baseline: `fe33b72` (2026-11-13), the commit Part B reviewed. It is an ancestor of `main` and already contains PRs #9 to #12.

**PRs merged after the baseline:**

| PR | Merged | Merge commit | Area | What changed for integration |
|---|---|---|---|---|
| #13 | 2026-11-13 | `76455f4` | BE | Upload size and format checks (`maxFileBytes`, `allowedMimeTypes`), CI |
| #14 | 2026-11-16 | `4f4f260` | BE | Upload tickets and the cleanup job; the `Origin` check on writes (S-04); `Cache-Control: no-store` (S-01); the development seed; the 2FA guess window (A-01); CORS `allowedHeaders` with a test |
| #15 | 2026-11-18 | `007911a` | FE | 4 files: products and categories pages redesigned (still local data); a required "Preferable Time" field at checkout; `time` on the local user type |

PR #15 is the only frontend change since the baseline (`git diff --stat fe33b72 origin/main -- frontend`: 4 files). Frontend files it didn't touch are byte-identical to what Part B reviewed, so Part B's references to them are still valid.

**Method:**
- The baseline-to-`main` diff, and `git grep` on `main` for every API call, data source and rule.
- A targeted Graphify query. The graph was built from the local `4f4f260`, so it doesn't include PR #15: for example, it puts `DEMO_ACCOUNTS` at line 59, against 62 on `main`. It was used for navigation only, and every finding below was checked in the source.
- `/code-review` (low) of the PR #15 diff: one finding (N-2), checked in the source.
- The backend contract comes from `backend/API.md`, which now owns it. Part B pointed at `PROGRESS.md` "API So Far".

**Not done:** no app was started, no API or database was called, and no tests were run. The test counts below come from the recorded CI results, not a new run.

## A2. Summary

- **The frontend is still not connected to the backend.**
  - PR #15 added no API calls. Every screen still reads `data/products.ts`, `lib/*-storage.ts` and `localStorage`.
  - The only `fetch` is `loginUser` (`services/auth.services.ts:12`). Its only importer, `components/auth/LoginForm.tsx`, isn't rendered by any page. The login page uses the demo `AuthContext.login()` (`app/(auth)/login/page.tsx:43`).
  - `services/api.ts`, `types/order.ts`, `types/category.ts` and `types/users.ts` are still empty (0 bytes).
- **The backend's phase 0 is done:** PR #13 and the CORS header (B-1) are on `main`, and the development seed (B-2) exists and has been run. The contract is unchanged. The additions are protections the frontend must respect (see N-3).
- **Nothing has been verified end to end.** There are no frontend tests and no end-to-end tests.
- **The next step is still the frontend's phases 1 and 2** (the API client and real auth). On the backend, A-04 and the 2FA API feedback should be finished before the frontend builds the screens that use them.

## A3. Status of every original finding

Status values: **Completed and verified**, **Implemented, not fully verified**, **Partially implemented**, **Not implemented**, **Blocked by a decision**, **Newly discovered** (A4), **No longer applicable**.

"Blocks integration" means the core flow (log in, browse, cart, checkout, orders, admin fulfilment) can't work end to end until it's done.

### Feature matrix (Part B §3)

| # | Feature | Status now | Evidence on `main` | What remains | Blocks integration |
|---|---|---|---|---|---|
| 1a–1d | Register, login, session, password reset | Backend: completed and verified. Frontend: **not implemented** | Demo accounts with passwords `AuthContext.tsx:62-79`; accounts kept in `localStorage` `:118-137`; local `resetPassword` `:324`, used by `app/(auth)/forgot-password/page.tsx:12`. Backend: auth, sessions and password-reset test files, CI green | FE-2, FE-3 | Yes |
| 1e | 2FA, Google sign-in | Backend: completed and verified (2FA, 18 A-01 regression tests). Frontend: **not implemented**. Google: **blocked by a decision** | No 2FA step in the frontend. Google sign-in awaits the client (`memory.md`) | FE-2 2FA step. Agree the 2FA feedback JSON first (`SECURITY_AUDIT.md` §11, "Planned") | 2FA: only for accounts with 2FA on. Google: no |
| 1f | Profile edit | **Blocked by a decision** (Q3) | PR #15 added `time` to the local profile (`AuthContext.tsx:18,29`). The backend has no profile fields | Q3 | No |
| 1g | Change password while logged in | **Blocked by a decision** (Q4) | Unchanged | Q4 | No |
| 1h | Roles | **Not implemented** (still incompatible) | `types/auth.ts:1`, `AuthContext.tsx:15` unchanged | FE-4 | Yes |
| 2a–2c, 3a, 4a, 4b, 4f | Product list and detail, fields, categories, search, category filter, pagination | Backend: completed and verified (catalogue tests, including index checks). Frontend: **not implemented** | `products/page.tsx:33-34` and `categories/page.tsx:39-40` use static `categories` and `useProducts()`, which reads `lib/product-storage` (`hooks/useProducts.ts`). No pagination | FE-4, FE-5; fix N-2 | Yes |
| 3b | Admin categories | **Not implemented** (frontend) | Unchanged | FE-9 | Yes (admin) |
| 4c, 4d | Sort, price filter | **Blocked by a decision** (Q1) | The frontend still sorts and filters in the browser (`products/page.tsx:114-134`, and the same in `categories/page.tsx`). `product.schema.ts` on `main` has no `sort`, `minPrice` or `maxPrice` | Q1, then B-3 or remove the controls | No |
| 4e | Offers only | **Blocked by a decision** (Q2) | Unchanged | Q2 | No |
| 5 | Cart | OK by design (unchanged) | `lib/shop-storage.ts` unchanged; item IDs are still numbers | IDs must become product `_id` strings | Yes, at checkout |
| 6 | Checkout | **Not implemented**; the field mismatch grew | `checkout/page.tsx:129-155` builds a local order with `email`, `city`, `subtotal`, `total` and `paymentMethod`; `:166` saves it to `localStorage`. PR #15 added a required time field (N-1) | FE-6, N-1 | Yes |
| 7 | Delivery fee and minimum | **Not implemented** (still incompatible) | `checkout/page.tsx:35` `DELIVERY_CHARGE = 50`, `:75-76`; no minimum | FE-7 | Yes |
| 8 | Customer orders | Backend: completed and verified (ownership tested; the orders module hasn't changed since the baseline). Frontend: **not implemented** | `lib/order-storage.ts` unchanged | FE-8 | Yes |
| 9 | Admin stats | **Not implemented** (frontend) | `app/admin/page.tsx` unchanged (`demoOrders`) | FE-9 | No (dashboard only) |
| 10 | Admin product CRUD | **Not implemented** (frontend) | Unchanged | FE-9, Q5 for `badge` | Yes (admin) |
| 11 | Image upload | Backend: implemented, not fully verified across both apps. Frontend: **not implemented** | Backend tests (`uploads`, `upload-cleanup`). Signed uploads were tested against the real Cloudinary account when the catalogue API was built (`PROGRESS.md`), but not through a browser. The contract grew in PR #14 (N-3) | FE-10, plus the N-3 upload rules | Yes (product images) |
| 12a–12e | Admin orders: list, status, delivery date, payment, methods | Backend: completed and verified (A-04 open). Frontend: **not implemented** (still incompatible) | `admin/orders/page.tsx:31-32` (`PROCESSING`, `SHIPPED`), `:138` toggles `PAID`/`UNPAID`; `lib/order-storage.ts:39` has 3 payment methods | FE-9 | Yes (admin) |
| 13 | CORS, cookies, refresh | Backend: **completed and verified**. Frontend: **not implemented** | `backend/src/app.ts:38-43` (`credentials: true`, `allowedHeaders` with `Idempotency-Key`); test `tests/jest/app.test.ts:30`. No refresh handling in the frontend | FE-1, FE-3 | Yes |
| 14 | Error handling | **Not implemented** (still incompatible) | `services/auth.services.ts:27` still reads `data.message` | FE-1, FE-11 | Yes |
| 15, 16 | Wishlist, admin users | **Blocked by a decision** (Q6) | Unchanged | Q6 | No |

### Frontend gaps (Part B §4)

| ID | Status now | Notes |
|---|---|---|
| FE-1 API client and base URL | Implemented, not fully verified (Phase 1, 2026-11-18, uncommitted, awaiting the frontend developer's review) | `frontend/lib/api/client.ts` (`apiFetch`, `ApiError`), `server-request.ts` and `server.ts` (`serverApiGet`), `frontend/types/api.ts`, `frontend/.env.example`; 19 unit tests, now also run in CI. No page uses it yet, and it hasn't made a real request to the backend. `services/api.ts` is still 0 bytes. Details in `FRONTEND_PROGRESS.md` |
| FE-2 Demo auth | Implemented, not fully verified (Phase 2, 2026-11-18, uncommitted) | Demo accounts and browser-stored passwords removed; login (with 2FA), register, `/auth/me`, logout, forgot and reset password (new `/reset-password` page) on the API. 7 real-backend integration tests pass; no browser test. Details in `FRONTEND_PROGRESS.md` |
| FE-3 Session refresh | Implemented, not fully verified (Phase 2) | `apiFetch`: one shared refresh after a 401, then one retry; only a refused refresh ends the session. Unit tests, plus a real-backend test of cookie rotation |
| FE-4 Types | Implemented, not fully verified (2026-11-19, uncommitted) | `types/auth.ts`, `product.ts`, `category.ts`, `order.ts`, `api.ts` match the backend shapes; integration tests compare real responses' keys. `types/users.ts` is still an empty placeholder |
| FE-5 Static catalogue | Implemented, not fully verified (Phase 3) | `components/catalog/ProductCatalog.tsx` (server search, category, pagination), detail by slug, featured, navbar search. Sort and price filter hidden (Q1). 4 real-backend integration tests |
| FE-6 Checkout | Implemented, not fully verified (Phase 4) | `POST /orders` with one Idempotency-Key per checkout, login required, stock and minimum errors handled; N-1 resolved (time in the note). 7 real-backend integration tests |
| FE-7 Delivery rules and currency | Implemented, not fully verified (Phase 4) | EUR from cents (`lib/money.ts`); minimum and fee preview (`lib/delivery.ts`), with the backend's order as the source of truth |
| FE-8 Customer orders | Implemented, not fully verified (Phase 5) | My Orders (paginated), details with the status timeline, confirmation page from `GET /orders/:id`; another customer gets 404 (tested) |
| FE-9 Admin pages | Implemented, not fully verified (Phase 6) | Dashboard, orders (allowed next steps only, delivery date, mark paid), categories, products. 11 real-backend integration tests. Users page (Q6) unchanged |
| FE-10 Image upload | Implemented, not verified end to end (Phase 6) | `lib/upload.ts`: signed direct upload, type and size checks, Cloudinary-only target; unit tests with a mocked Cloudinary. Needs a run with the real Cloudinary account |
| FE-11 Error handling | Implemented, not fully verified | `apiErrorMessage` on every connected page; specific handling for stock, minimum, idempotency, 401 and network errors |
| FE-12 Loading, empty and error states | Partially implemented | Skeletons, empty states and "Try again" on the connected pages. Still no `loading.tsx`, `error.tsx` or `not-found.tsx` files |
| FE-13 Admin route guard | Implemented, not fully verified (Phase 2) | `app/admin/layout.tsx` checks the role from `AuthContext`, which now comes from `GET /auth/me`. The API enforces the role on every admin route (integration test: a customer gets 403 from `/admin/stats`) |

### Backend gaps (Part B §5)

| ID | Status now | Evidence |
|---|---|---|
| B-1 PR #13 and the CORS change | **Completed and verified** | PR #13 merged (`76455f4`); the CORS change shipped in PR #14, with the `app.test.ts:30` test; CI green on `main` (run `43933301126`) |
| B-2 No product data | **Completed** (implemented and run; not checked live today) | `backend/src/scripts/seed-dev-catalog.ts`, `tests/dev-seed.test.ts`; 14 categories and 100 products, run on the development database on 2026-11-13 (`PROGRESS.md`). The products have **no images**, so image display needs real uploads |
| B-3 Sort and price filter | Blocked by a decision (Q1) | Still absent from `product.schema.ts` |
| B-4 Offers filter | Decided by the client (2026-11-18), **backend contract change proposed, awaiting approval** | `/offers` should list products with an active discount: proposed `GET /products?onSale=true` (details in `backend/PROGRESS.md`). Until then the frontend shows "Offers are coming soon" |
| B-5 Profile, change password | Blocked by a decision (Q3, Q4) | — |
| B-6 Category `nameNp`, badges | Blocked by a decision (Q5) | — |
| B-7 Public stock numbers | Blocked by a decision (Q7) | — |
| B-8 User management | Blocked by a decision (Q6) | — |
| B-9 Legal product information | Blocked by a decision (Q8) | — |

### Security and reliability concerns (Part B §8)

| # | Status now |
|---|---|
| 1 Demo credentials in the browser | Still present (`AuthContext.tsx:62-79`). See A7 |
| 2 Admin guard trusts `localStorage` | Unchanged (FE-13). The API is protected |
| 3 Server components and cookies | Still applies once data is fetched |
| 4 Cookie domain in production | Still open; a launch task (`architecture.md` §8) |
| 5 Double submit | Backend: completed and verified (`tests/orders.test.ts:617-642`, including parallel requests). Frontend: not implemented (FE-6) |
| 6 Frontend CSP | Not applied (not re-checked beyond the unchanged files) |
| 7 No frontend tests | Unchanged: no test files, `package.json` has only `lint` and `build`, and CI runs only those (`ci.yml:63,65`) |
| 8 Rate limits | Unchanged. Show a message on 429 |

## A4. Newly discovered

**N-1 (Medium; FE + Client): required "Preferable Time" field at checkout**
- **Evidence:** PR #15, `frontend/app/(store)/checkout/page.tsx:331-344`, required, also saved on the local user (`AuthContext.tsx:18,29`). Its `autoComplete="street-address"` (`:339`) is copied from the address field and is wrong.
- **Backend:** `delivery` is a strict object `{ name, phone, address, locality, note? }` (`backend/src/modules/orders/order.schema.ts:24-35`). An extra `time` field gets a 400 `VALIDATION_ERROR`.
- **Scope:** "delivery time" isn't in `PRD.md` or `SRS.md`.
- **Options:**
  - (a) Drop the field for v1.
  - (b) Send it inside `note` (at most 500 characters), with no contract change.
  - (c) A change request for a structured delivery-time field.
- **Recommendation:** (b) until the client decides (Q11).
- **Blocks integration:** yes, for checkout, until one option is chosen.

**N-2 (Low today, Medium once connected; FE): the price filter hides higher-priced products**
- **Evidence:** the filter always runs with a fixed cap of 1000, which is also the slider's maximum: `products/page.tsx:37,61,114` and `categories/page.tsx:43,65,115`. It predates PR #15 (`fe33b72` `products/page.tsx:35,111`). Found by `/code-review` and checked in the source.
- **Effect:** with today's static prices nothing is hidden. Once prices come from the API in cents, every product above €10.00 (1000 cents) is hidden at the default settings and after "Clear Filters".
- **Action:** filter only after the user moves the slider, or remove the slider if Q1 says no price filter. Do this during the catalogue work.

**N-3 (Info; FE must handle): backend rules added since the baseline** (`backend/API.md`)
- **Origin check (S-04, `API.md:15-17`):** writes from a browser must come from exactly `CLIENT_URL`'s origin, otherwise 403 `FORBIDDEN`. In development, open the frontend at the configured origin (for example `http://localhost:3000`, not `127.0.0.1`).
- **Upload lifecycle (`API.md:42,126-129,149-150`):**
  - An uploaded image that no product saves is deleted by the cleanup job about 24 hours after its signature, so save the product soon after uploading.
  - A save can get 409 `UPLOAD_EXPIRED` (upload again), 400 `details.images` or 503 `IMAGE_CHECK_UNAVAILABLE`.
- **2FA (`API.md:96`):** guesses are limited per account, at most 5 in a fixed 15-minute window, and asking for a new code doesn't reset them. The planned `codeSent` and `retryAfterSeconds` fields need agreeing with the frontend developer before the 2FA screen is built.
- **Caching (`API.md:14`):** every response has `Cache-Control: no-store`. Don't rely on browser caching of API responses.

## A5. Business-rule compatibility (at `007911a`)

| Rule | Backend (the source of truth) | Frontend | Status |
|---|---|---|---|
| Currency | EUR, integer cents | `Rs.` with `en-NP`, decimals (`checkout/page.tsx:38`; products and categories pages) | Incompatible |
| Minimum order | €20.00 subtotal (`MINIMUM_ORDER_NOT_MET`) | none | Incompatible |
| Delivery fee | €5.00 below €30.00, free from €30.00 | flat `50` (`checkout/page.tsx:35,75-76`) | Incompatible |
| Payment | COD only. `POST /orders` takes no payment field | The local order says `"CASH_ON_DELIVERY"` (`checkout/page.tsx:155`), but the type still allows 3 methods (`lib/order-storage.ts:39`) | Partial. The checkout only offers cash, but it must not send any payment field |
| Delivery area | all of Malta: `locality` | a `city` field (`checkout/page.tsx:56,139`) with the placeholder "Kathmandu, Lalitpur..." (`:308`) | Incompatible |
| Delivery time | none | required "Preferable Time" | Newly discovered (N-1) |
| Prices from the client | rejected (400); the server works out the prices and totals | worked out locally (`checkout/page.tsx:70-76,118-152`) | Fine as a preview only; they must not be sent |
| Guest checkout | login required | allowed locally | Incompatible |
| Status path, payment marking | strict path; paid once, after delivery | free choice; `PAID`/`UNPAID` toggle | Incompatible |
| Product and category fields | Part B §6 | unchanged | Incompatible |

## A6. Testing gaps

**What exists:**
- **Backend:** 235 node:test and 32 Jest tests, passing in CI on `main` (run `43933301126`, recorded in `PROGRESS.md`; not re-run for this update).
  - Most are API and integration tests: real HTTP requests to the app, against in-memory MongoDB. They cover auth, 2FA, sessions, password reset, Google sign-in, orders (including idempotency and parallel races), products, categories, uploads, upload cleanup, hardening and the development seed.
  - Some are unit tests (validation, models).
  - Jest and Supertest cover app-level behaviour such as CORS and cookies.
- **Frontend:** none. There are no unit, component or end-to-end tests, and CI runs only lint and build.

**What's missing:**
- **End to end:** nothing. No workflow has been verified across both apps.
- The joint test list (Part B, Task lists §3) is still open in full. The first ones to automate, once the matching screens are connected:
  1. login, including the 2FA step, plus refresh and logout
  2. checkout below €20 (rejected), from €20 to €30 (€5 fee) and €30 or more (free), plus a double click (one order)
  3. an admin moving an order through every status, setting a delivery date and marking it paid
  4. a customer calling an admin route (403).

## A7. Security and data integrity relevant to integration

Not a new security review. The backend findings stay in `documentV1/SECURITY_AUDIT.md` §10 and §11.

- **High (FE, must not ship): demo accounts and passwords in the frontend bundle and `localStorage`** (`AuthContext.tsx:62-79`, `:118-137`), plus a forgot-password page that sets a password locally (`:324`).
  - They are not a live exposure: Part B §8.1 confirmed they don't match the real admin account, and the API never accepts them.
  - FE-2 removes them.
- **Low (BE): A-04.** Two "mark paid" clicks at the same moment can both succeed and log the payment twice. A cancel and a delivery-date change at the same moment can leave a stale history entry. This matters once the admin orders screen is connected. The plan is ready and awaits approval.
- **Medium (Joint, launch):** the production cookie domain and `CLIENT_URL` (Part B §8.4) are still open.
- **Admin authorisation:** enforced on the server (`requireAuth` + `requireRole("admin")`) and tested. The frontend guard is cosmetic, which is acceptable.

## A8. Client decisions still required

- **Q1 to Q10 (Part B §12):** none are recorded as answered in `memory.md` or `PROGRESS.md`.
- **New, Q11:** delivery time. Should customers give a preferred delivery time? If so, is free text in the note enough, or is a structured time slot wanted (a change request)? See N-1.
- **Also pending (`memory.md`):**
  - Google sign-in (affects 1e and A-08)
  - a limit of two active unpaid orders per customer (P-04)
  - the bulk-import format for about 1,000 products
  - newsletter consent, GDPR retention
  - who provides product photos.

## A9. Prioritised roadmap

Phase 0 (backend) is done. The frontend steps are the critical path. The backend work runs alongside, timed so it's ready before the screen that needs it.

| Step | Work | Owner | Depends on | Backend alongside |
|---|---|---|---|---|
| 1 | `api()` client, the API address variable, types from `API.md`, error handling (FE-1, FE-4, FE-11) | FE | — | Agree the 2FA feedback JSON with the frontend developer |
| 2 | Auth on the API: login with the 2FA step, register, `/auth/me`, refresh, logout, forgot and reset password; delete the demo accounts; guard via `/auth/me` (FE-2, FE-3, FE-13) | FE | 1 | Implement the agreed 2FA feedback |
| 3 | Catalogue from the API: paginated list, search, category filter, product page by `slug`, featured; one EUR formatter; fix N-2; hide sort and price filter until Q1 (FE-5, FE-7) | FE | 1 | A-04, A-07 |
| 4 | Checkout: `POST /orders` with `Idempotency-Key`, the minimum and fee preview, error handling, login required; decide N-1 (FE-6) | FE + Client (Q11) | 2, 3 | — |
| 5 | My Orders: list, detail, status timeline, delivery date (FE-8) | FE | 4 | — |
| 6 | Admin: stats, orders (next allowed status only, delivery date, mark paid), products and categories, signed upload with the N-3 rules (FE-9, FE-10) | FE | 2 | A-04 must be merged first |
| 7 | Joint end-to-end run of the A6 workflows on the development API; a frontend checkout smoke test in CI | Joint | 4 to 6 | — |
| 8 | Extras once decided: Q1 to Q7 (B-3 to B-8) | BE then FE | Client | — |
| 9 | Loading, empty and error states (FE-12), `UX_REVIEW.md`, CSP, production domains and cookies | FE, Joint | 3 to 7 | Launch checklist (`architecture.md` §8) |

**Next tasks:**
- **Frontend developer:** steps 1 and 2. Every other screen depends on the API client and a real session.
- **Backend developer:**
  - first, agree the 2FA feedback JSON so step 2 is built once
  - then A-04, so it's on `main` before the admin orders screen (step 6) is connected
  - then A-07.

---

# Part B: Original assessment (2026-11-13, historical)

Kept as written on 2026-11-13. Its statuses are superseded by Part A.

Date: 2026-11-13. Audit only: no application code was changed.

**What was read, and what wins:** the source code. `UX_REVIEW.md`, `FRONTEND_PROGRESS.md`, `backend/PROGRESS.md` and `documentV1/*` were read for context, but where they disagree with the code, the code wins.

**Code state reviewed:**
- The local checkout is branch `feature/security-hardening`, at commit `fe33b72` (PR #13, open, CI passing, not merged).
- The working copy also has an uncommitted CORS change, `allowedHeaders` in `backend/src/app.ts:38`.
- Findings that depend on either are marked **(PR #13)** or **(uncommitted)**.

**Skills and tools checked:**
- **Available:** `/code-review`, `mattpocock-skills:code-review`, `diagnosing-bugs`, `tdd`, `codebase-design`, `domain-modeling` and `archify`.
- **Not available to the assistant:** `grill-with-docs`. Only the user can start it.
- **Not used:** the review and TDD skills, because this is a contract comparison with no diff to review and no bug to reproduce.
- **MCP:** no GitHub or database tools are connected.
- **Method:** reading the code directly, plus the live checks noted below.

**Live facts (2026-11-13):**
- The backend at `http://localhost:4000` answers `/api/v1/health` and `/api/v1/health/ready` with 200.
- The development database has **no products and no categories**: `GET /products` and `GET /categories` both return `total: 0`.
- The frontend at `http://localhost:3000` serves every page with 200, and sends **no requests** to the backend.

**Owners:**
- **BE**: the backend developer.
- **FE**: the frontend developer.
- **Joint**: both.
- **Client**: a business decision.

---

## 1. Executive summary

**The backend is complete for the v1 scope** (PRD section 5):
- auth with httpOnly cookie sessions, refresh, password reset, 2FA and Google sign-in
- the catalogue: categories and products with search, a category filter, featured products and pagination
- signed Cloudinary uploads
- transactional COD checkout with the €20 minimum and €5 delivery below €30 (free from €30)
- double-submit protection on checkout
- customer order history
- admin order management with a strict status path
- admin stats.

It's covered by 165 node:test tests and 7 Jest tests, and CI runs them.

**The frontend isn't connected to it at all:**
- All data comes from `data/products.ts`, hard-coded arrays and `localStorage`.
- The only API call, `loginUser`, is never used, calls the wrong path, and reads the wrong response shape.
- `services/api.ts` is empty (0 bytes).
- `types/order.ts`, `types/category.ts` and `types/users.ts` are empty.
- There's no `.env.local`.

**So almost every feature is "Frontend missing".** Integration is mostly frontend work against a backend contract that already exists.

**Where the backend lacks something the frontend's current screens use, the business has to decide first:**
- sorting products by price, and filtering by maximum price
- an "offers only" product filter
- editing the customer profile, and changing the password while logged in
- Nepali category names
- product badges
- admin user management.

**Rule differences that must be settled before launch:**
- delivery charge: €5 below €30, against the frontend's flat 50
- minimum order: €20, against none in the frontend
- currency: EUR, against the frontend's `$` and `Rs.`
- order statuses: five steps plus cancelled, against the frontend's six
- payment methods: COD only, against the frontend's three.

---

## 2. Current architecture

```
Browser (Next.js 16, React 19, Tailwind 4)          Express 5 API (TypeScript), prefix /api/v1
 ├─ store pages  ── today: data/products.ts           ├─ /auth/*        httpOnly cookies (access 15 min, refresh 7 days)
 ├─ cart         ── today: localStorage               ├─ /categories, /admin/categories
 ├─ checkout     ── today: localStorage               ├─ /products, /admin/products
 ├─ account      ── today: localStorage               ├─ /admin/uploads/signature → browser → Cloudinary
 └─ /admin/*     ── today: localStorage + demo data   ├─ /orders (login), /admin/orders, /admin/stats
                                                      └─ MongoDB Atlas (Mongoose), transactions for checkout
```

- **Mount points:** `backend/src/app.ts:69` mounts `/api/v1`, and `backend/src/routes.ts:39-47` mounts the modules.
- **Response format, used everywhere:**
  - success: `{ success: true, data, message? }`
  - error: `{ success: false, error: { code, message, details? } }`
- **Cookies and CORS:** sessions are cookies only, and tokens never appear in a response body. CORS allows a single origin, `CLIENT_URL` (`app.ts:33`), with credentials.
- **Cart:** kept in the browser by design. The PRD and the backend's decision log say "guests keep their cart in the browser", and there's no server-side cart.

---

## 3. Feature-by-feature compatibility matrix

Status values:
- **OK**: implemented and compatible
- **Incompatible**: implemented but incompatible
- **FE missing**: the frontend is missing it
- **BE missing**: the backend is missing it
- **Partial**: partly implemented
- **Unverifiable**: can't be checked from here

| # | Feature | Backend (actual) | Frontend (actual) | Status |
|---|---|---|---|---|
| 1a | Register | `POST /auth/register` `{username,email,password}` → 201 `{user}` + cookies (`auth.routes.ts:37-42`, `auth.schema.ts:46-50`) | `register(name,email,password)` saves to `localStorage` (`context/AuthContext.tsx:34`) | FE missing |
| 1b | Login | `POST /auth/login` → `{user}` or `{requires2FA:true}` (`auth.controller.ts:65,70`) | Login page uses `AuthContext.login()` with demo accounts. The unused `loginUser` calls `/api/auth/login` (`services/auth.services.ts:13`) | Incompatible (path and shape) / FE missing |
| 1c | Session (me, refresh, logout) | `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout` (`auth.routes.ts:56-58`) | `localStorage` key `malta-user` (`AuthContext.tsx:154`) | FE missing |
| 1d | Forgot and reset password | `POST /auth/forgot-password`, `POST /auth/reset-password` (`auth.routes.ts:60-75`) | `resetPassword(email,newPassword)` sets a password directly in `localStorage` (`AuthContext.tsx:39`) | FE missing (and the current page is unsafe by design) |
| 1e | 2FA, Google sign-in | `/auth/2fa/*`, `POST /auth/google` (`auth.routes.ts:50-55,77-81`) | none | FE missing |
| 1f | Profile edit (name, phone, address) | **none**. The user model has no phone or address. Phone and address are collected per order (`order.schema.ts:24-35`) | `updateProfile()` in `localStorage` (`app/(store)/account/page.tsx:49-52`) | BE missing (decision needed, Q3) |
| 1g | Change password while logged in | **none**. Only the email reset flow exists | Admin settings form (`app/admin/settings/page.tsx:53-106`) | BE missing (decision needed, Q4) |
| 1h | Roles | `customer` and `admin` (`users/user.model.ts:3`) | `"customer" \| "admin" \| "superadmin"` (`types/auth.ts:1`), and `"user" \| "admin"` (`AuthContext.tsx:15`) | Incompatible |
| 2a | Product list | `GET /products?page&limit&q&category&featured` → `{items,pagination}` (`product.routes.ts:27`, `product.schema.ts:75-83`) | `data/products.ts`, plus hard-coded cards in `components/layout/FeaturedProducts.tsx` | FE missing |
| 2b | Product detail | `GET /products/:slug` (`product.routes.ts:28`) | `/products/[id]`, `Number(params.id)` against static data (`app/(store)/products/[id]/page.tsx:20,35-39`) | Incompatible (id against slug) |
| 2c | Product fields | `nameEn nameNp slug price offerPrice priorLowestPrice unit stock category shopRating isFeatured images.url description` (`product.service.ts:14-20`) | `_id name image price originalPrice rating reviews nameNp category` (`types/product.ts:1-10`) | Incompatible |
| 3a | Category list | `GET /categories` → `{items:[{_id,name,slug}],pagination}`, default limit 20, max 50 | `lib/category-storage.ts` with `name`, `nameNp`, `isVisible` (`:6-8`) | FE missing; the `nameNp` field doesn't exist in the backend |
| 3b | Admin categories | `POST /categories`, `PATCH /categories/:id`, `DELETE /categories/:id` (soft delete), `GET /admin/categories` | `localStorage` CRUD | FE missing |
| 4a | Search | `q` searches English and Nepali names and the description, with a text index (`product.schema.ts:76`) | searches in the browser (`app/(store)/products/page.tsx`) | FE missing |
| 4b | Category filter | `category=<slug>` | in the browser | FE missing |
| 4c | Sort | **fixed**: newest first, or by relevance when `q` is set (`product.service.ts:19-21,32-34`) | "popular", "price-low", "price-high", … (`products/page.tsx:38-41,114-134`) | BE missing (decision needed, Q1) |
| 4d | Price filter | **none** | `maxPrice` slider (`products/page.tsx:58,111`) | BE missing (decision needed, Q1) |
| 4e | Offers only | **none**. `offerPrice` exists, but there's no filter | `/offers` page from static data | BE missing (decision needed, Q2) |
| 4f | Pagination | `page`/`limit` (≤50) with `{page,limit,total,totalPages}` | none; shows every item | FE missing |
| 5 | Cart | none by design: the cart stays in the browser | `localStorage` `malta-cart`, items `{id:number,name,price,image,quantity}` (`lib/shop-storage.ts:1-9`) | OK by design. Item IDs must become product `_id` strings, and prices are display-only |
| 6 | Checkout | `POST /orders` (login required), body `{items:[{productId,qty≤99}]≤50, delivery:{name,phone,address,locality,note?}}`, strict. Optional `Idempotency-Key` header **(PR #13 docs; the code is on main)** (`order.schema.ts:9-35`, `order.routes.ts:12-14`) | Saves to `localStorage` with `email`, `city`, `deliveryCharge` and `total` (`app/(store)/checkout/page.tsx:53-56,127`) | FE missing, plus field mismatches |
| 7 | Delivery fee and minimum | Server-side: €20.00 minimum (`MINIMUM_ORDER_NOT_MET`), €5.00 below €30.00, free from €30.00 (`order.service.ts:15-17,116`) | `DELIVERY_CHARGE = 50`, no minimum (`checkout/page.tsx:35`) | Incompatible |
| 8 | Customer order history | `GET /orders/mine` (paginated), `GET /orders/:id` (own orders only, with `statusHistory: [{status, at}]`) (`order.routes.ts:16-17`) | `localStorage` `malta-orders` (`lib/order-storage.ts`) | FE missing |
| 9 | Admin stats | `GET /admin/stats` → `{totalRevenue, ordersToday, pendingOrders}` in cents | `demoOrders` (`app/admin/page.tsx:43`), with a "sample data" banner (`:258`) | FE missing |
| 10 | Admin product CRUD | `POST /products`, `PATCH /products/:id`, `DELETE /products/:id` (soft), `GET /admin/products?q&category&isActive`, `GET /admin/products/:id` (`product.routes.ts:29-53`) | `localStorage` with `name`, `originalPrice`, `badge` and `imageFile` (`components/admin/products/ProductForm.tsx:19-24`) | FE missing; `badge` doesn't exist in the backend (Q5) |
| 11 | Image upload | `POST /admin/uploads/signature` → `{uploadUrl, apiKey, timestamp, folder, allowedFormats, signature}`, plus `allowedMimeTypes` and `maxFileBytes` **(PR #13)**. The browser uploads to Cloudinary, and the server checks size and format when the product is saved **(PR #13)** (`upload.routes.ts:9`, `upload.service.ts:39-45`) | Holds a `File` in memory and requires one (`ProductForm.tsx:22,105`); there's no upload | FE missing |
| 12a | Admin order list | `GET /admin/orders?page&limit&status&from&to&q` | `localStorage` with a status filter | FE missing |
| 12b | Status updates | `PATCH /admin/orders/:id/status` `{status, note?}`, strict path `pending→confirmed→packed→out_for_delivery→delivered`, and `cancelled` from `pending` or `confirmed` | Free choice among `PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED, CANCELLED` (`app/admin/orders/page.tsx:31-32,127`) | Incompatible |
| 12c | Delivery date | `PATCH /admin/orders/:id/delivery-date` `{estimatedDeliveryDate: YYYY-MM-DD \| null}` | shown on customer orders from `localStorage` | FE missing |
| 12d | Payment status | `PATCH /admin/orders/:id/payment` `{paymentStatus:"paid"}`, only once the order is delivered, and only once | Toggles `PAID` and `UNPAID` freely (`admin/orders/page.tsx:137-140`) | Incompatible |
| 12e | Payment methods | `COD` only | `"CASH_ON_DELIVERY" \| "BANK_TRANSFER" \| "MOBILE_WALLET"` (`lib/order-storage.ts:39`) | Incompatible |
| 13 | CORS, cookies, refresh | One origin from `CLIENT_URL`, `credentials:true`, headers `Content-Type, Authorization, Idempotency-Key` **(uncommitted)**. Access cookie `SameSite=Lax`; refresh cookie `Strict`, path `/api/v1/auth` | `credentials:"include"` in the unused `loginUser` only (`services/auth.services.ts:19`); no refresh handling | Partial (backend ready, frontend missing) |
| 14 | Error handling | Standard error format with codes such as `VALIDATION_ERROR`, `ITEMS_UNAVAILABLE` and `MINIMUM_ORDER_NOT_MET`, and `details` per field | Reads `data.message` (`services/auth.services.ts:27`), which is always undefined in this API | Incompatible |
| 15 | Wishlist | none | `localStorage` | Not in the PRD (Q6) |
| 16 | Admin users page | none | Placeholder text (`app/admin/user/page.tsx`) | Not in the PRD (Q6) |

---

## 4. Confirmed frontend gaps

Each item lists the severity, the evidence, the current frontend, the backend, the required action, and the owner (FE in every case).

**FE-1 (Critical): No API client or base URL**
- **Evidence:** `services/api.ts` is empty; there's no `.env.local`; the only use of `NEXT_PUBLIC_API_URL` is `services/auth.services.ts:7`.
- **Backend:** everything is under `http://localhost:4000/api/v1` (`app.ts:69`).
- **Action:** add `NEXT_PUBLIC_API_URL=http://localhost:4000` to `frontend/.env.local`. Then write one `api()` helper that:
  - prefixes `/api/v1`
  - always sends `credentials:"include"`, and JSON bodies with `Content-Type: application/json`
  - returns `data` when `success:true`, and throws an `ApiError` holding `{status, code, message, details}` otherwise.

**FE-2 (Critical): Auth is local demo data**
- **Evidence:** `context/AuthContext.tsx:59-72` (demo accounts with passwords), `:115-154` (accounts and the current user in `localStorage`).
- **Backend:** cookie sessions (`auth.routes.ts`, `auth.controller.ts:65-111`).
- **Action:**
  - Rebuild `AuthContext` on top of the API: `GET /auth/me` on load, `POST /auth/login`, `/auth/register` and `/auth/logout`.
  - Handle `{requires2FA:true}` by showing the code form and posting to `/auth/2fa/validate`.
  - Delete `DEMO_ACCOUNTS` and every `localStorage` write for users or passwords.

**FE-3 (Critical): No session refresh**
- **Evidence:** no 401 handling anywhere.
- **Backend:** access cookie 15 minutes, refresh cookie 7 days; `POST /auth/refresh` rotates them.
- **Action:** inside `api()`, on a 401 call `POST /auth/refresh` once (shared by parallel requests), then retry. If the refresh fails too, the user is logged out.

**FE-4 (Critical): Types don't match the API**
- **Evidence:**
  - `types/auth.ts:1-17`: `_id`, `name`, role `superadmin`
  - `types/product.ts:1-10`
  - `lib/order-storage.ts:2-42`
  - `types/order.ts`, `types/category.ts` and `types/users.ts` are empty.
- **Backend:**
  - user `{id, username, email, role:"customer"|"admin", twoFactorEnabled}`
  - product fields at `product.service.ts:14-20`
  - order model at `backend/src/modules/orders/order.model.ts`.
- **Action:** write the types from the backend contract (`backend/PROGRESS.md` → "API So Far"). Money is an integer number of cents, and IDs are strings.

**FE-5 (Critical): The catalogue uses static data**
- **Evidence:** `data/products.ts`, `components/layout/FeaturedProducts.tsx` (hard-coded `$` prices) and `lib/product-storage.ts`.
- **Backend:** `GET /products`, `/products/:slug`, `/categories`.
- **Action:**
  - Fetch from the API, with pagination.
  - Change the route to `/products/[slug]`.
  - Delete the static data once the placeholder seed exists (see B-2).

**FE-6 (Critical): Checkout doesn't place real orders**
- **Evidence:** `app/(store)/checkout/page.tsx:35,53-56,127` (saves to `localStorage` with `email` and `city`, flat fee 50).
- **Backend:** `POST /orders`, strict body, prices worked out on the server, login required.
- **Action:**
  - Send `{items:[{productId:_id, qty}], delivery:{name, phone, address, locality, note?}}`, with no email, prices, fee or total.
  - Send `Idempotency-Key: crypto.randomUUID()`, one per attempt, reused on retry.
  - Disable the button while the request is in flight.
  - Show the returned `order`.
  - Handle `ITEMS_UNAVAILABLE` (409, `details.items[{productId, available}]`), `MINIMUM_ORDER_NOT_MET` (400) and 429.
  - Send guests to login, keeping the cart.

**FE-7 (High): Delivery rules and currency**
- **Evidence:** `checkout/page.tsx:35` (`DELIVERY_CHARGE = 50`); `components/product/ProductCard.tsx:70,75` (`$`); "Rs." in 13 files.
- **Backend:** EUR cents; €20 minimum; €5 below €30 and free from €30 (`order.service.ts:15-17`).
- **Action:**
  - Use one `formatPrice(cents)` with `Intl.NumberFormat("en-MT",{style:"currency",currency:"EUR"})`.
  - In the cart, show "Minimum order €20" and "Free delivery from €30" as a preview only. The order response is the source of truth.

**FE-8 (High): Customer orders**
- **Evidence:** `app/(store)/orders/page.tsx` and `lib/order-storage.ts`.
- **Backend:** `GET /orders/mine`, `GET /orders/:id` with `statusHistory`.
- **Action:**
  - Show lists and details from the API.
  - Draw a status timeline from `statusHistory`.
  - Show `estimatedDeliveryDate` when it's set.
  - Use the backend's statuses: `pending`, `confirmed`, `packed`, `out_for_delivery`, `delivered`, `cancelled`.

**FE-9 (High): Admin pages use local and demo data**
- **Evidence:** `app/admin/page.tsx:43` (`demoOrders`); `app/admin/orders/page.tsx:31-32,127,137-140`; products and categories in `localStorage`.
- **Backend:** `/admin/stats`, `/admin/orders*`, `/admin/products*`, `/admin/categories`, `/products` and `/categories` writes.
- **Action:**
  - Connect each screen.
  - The status control offers only the next allowed steps from the status path, and handles `INVALID_STATUS_TRANSITION` (409).
  - "Mark paid" appears only for `delivered` + `pending` and can't be undone.
  - Remove the "sample data" banner when done.

**FE-10 (High): Image upload**
- **Evidence:** `components/admin/products/ProductForm.tsx:22,105` keeps a `File` and never uploads it.
- **Backend:** the signature endpoint, `maxFileBytes`/`allowedMimeTypes` **(PR #13)**, and the product save expects `images:[{url, publicId}]` from this store's Cloudinary `products` folder.
- **Action:**
  1. `POST /admin/uploads/signature`.
  2. Check `file.size` and `file.type` against `maxFileBytes` and `allowedMimeTypes`.
  3. POST `FormData{file, api_key, timestamp, folder, allowed_formats, signature}` to `uploadUrl`.
  4. Store `{url: secure_url, publicId: public_id}`.
  5. Send `images` with the product save.

  Handle the 400 `details.images` and 503 `IMAGE_CHECK_UNAVAILABLE` errors **(PR #13)**.

**FE-11 (High): Error handling**
- **Evidence:** `services/auth.services.ts:27` reads `data.message`.
- **Backend:** `error.message`, and `error.details` per field (`VALIDATION_ERROR`) or `_form`.
- **Action:** show `details[field][0]` next to each field, `error.message` in a banner, and a "Too many attempts" message on 429.

**FE-12 (Medium): Loading, empty and error states**
- **Evidence:** there's no `loading.tsx`, `error.tsx` or `not-found.tsx` (`UX_REVIEW.md` M-1).
- **Why it matters:** these become necessary once data is fetched.
- **Action:** add skeletons for the product grid, product detail, orders and admin tables; empty states for an empty catalogue, which is the case today, and for no orders; and retry on errors.

**FE-13 (Medium): Admin route guard**
- **Evidence:** `app/admin/layout.tsx` checks the `localStorage` role.
- **Backend:** every admin API route uses `requireAuth` + `requireRole("admin")`.
- **Action:** guard the layout with `GET /auth/me` and a check that `role === "admin"`, and redirect otherwise. The server is the real protection, so the frontend guard only controls what the user sees.

**Later UI/UX work, not needed to connect:** everything in `UX_REVIEW.md`: contrast, the phone menu, labels, the intro, made-up testimonials, brand consistency, button styles and `next/image`. C-1 (currency) overlaps FE-7 and should be done during integration.

---

## 5. Confirmed backend gaps

Each item lists what the business needs. None of them blocks the core purchase flow. That flow (browse, cart, checkout, orders, admin fulfilment) is fully supported today.

**B-1 (High): PR #13 and the CORS change aren't merged** (BE)
- **Evidence:** branch `feature/security-hardening`, PR #13, open. `app.ts:38` `allowedHeaders` is uncommitted.
- **Why it matters:** the upload size limits and the `Idempotency-Key` CORS header aren't on `main`. Without the header in `allowedHeaders`, the default `cors` package still echoes requested headers, so the idempotency key works from the browser either way. Explicit is safer.
- **Action:** merge PR #13, then commit the CORS change (with its tests) in a separate PR.

**B-2 (High): No product data** (BE)
- **Evidence:** live `GET /products` returns `total: 0`. "Temporary script to seed 100 placeholder products" is still open in `backend/PROGRESS.md`.
- **Why it matters:** the frontend can't test the catalogue, cart or checkout against real data.
- **Action:** add the seed script, development only, refusing to run in production. It should create categories and products with `nameEn`, `nameNp`, `unit`, prices in cents, some `offerPrice`, `isFeatured`, and images in the Cloudinary `products` folder or a documented placeholder.

**B-3 (Medium, needs Q1): Product sorting and price filter** (BE)
- **Evidence:** the sort is fixed at `product.service.ts:19-21,32-34`. `publicProductQuerySchema` (`product.schema.ts:75-83`) has no `sort`, `minPrice` or `maxPrice`.
- **Frontend:** has "price-low", "price-high" and "popular" sorts and a max-price slider (`products/page.tsx:38-41,58,111-134`).
- **Why it matters:** sorting by price is standard in a grocery shop. Sorting in the browser stops working once results are paginated.
- **Action, if approved:**
  - Add `sort=newest|price_asc|price_desc` (no "popular": there's no sales signal yet), with an index of `{isActive, effectivePrice}` or `price`.
  - Add `maxPrice`/`minPrice` in cents to the strict schema.
  - Note: `offerPrice` complicates "effective price". Either store an `effectivePrice` field, kept up to date on save, or sort on `price` only.

**B-4 (Medium, needs Q2): "Offers only" filter** (BE)
- **Evidence:** no filter on `offerPrice` exists.
- **Frontend:** the `/offers` page.
- **Why it matters:** an offers page needs it once data is paginated.
- **Action, if the offers page is kept:** add `onSale=true` (`offerPrice != null`) with an index.

**B-5 (Medium, needs Q3 and Q4): Profile edit and change password** (BE)
- **Evidence:** only `GET /auth/me` exists (`auth.routes.ts:58`). The user model has no phone or address.
- **Frontend:** account profile edit (`account/page.tsx:49-52`) and admin settings change-password (`admin/settings/page.tsx:53-106`).
- **Why it matters:** customers expect to fix their name. Admins expect to change their password without the email flow.
- **Options:**
  - (a) Add `PATCH /auth/me {username}` and `POST /auth/change-password {currentPassword, newPassword}`. Change-password must bump `tokenVersion`, ending all sessions, and be rate-limited.
  - (b) Keep v1 minimal: remove those forms and use forgot-password.
- **Phone and address:** keep them per order, as decided for v1; saving them on the profile is a scope change.

**B-6 (Low, needs Q5): Category Nepali names and product badges** (BE)
- **Evidence:** the category model has only `name`, `slug` and `isActive` (`category.model.ts:4-12`); products have no `badge`.
- **Frontend:** categories have `nameNp` (`lib/category-storage.ts:7`); `ProductForm` has `badge` (`:24`).
- **Action, if wanted:**
  - Add a `nameNp` category name. That's a small additive change to the schema and the model.
  - Instead of a free-text badge, work out badges from the data: "Sale" from `offerPrice`, "Featured" from `isFeatured`. That keeps admins from typing misleading labels such as "Best Seller" with no sales data.

**B-7 (Low): Stock numbers are public** (BE)
- **Evidence:** `stock` is in `LIST_FIELDS` (`product.service.ts:14-15`).
- **Why it matters:** exact stock shows inventory to competitors. The frontend only needs "in stock", "low stock" or "out of stock".
- **Action:** a business call (Q7). Keep it as is, or return `inStock` and `lowStock` publicly and keep `stock` for admin.

**B-8 (Low): Seeded admin, no user management** (BE)
- **Evidence:** admins only come from `npm run seed:admin`. There's no `/admin/users`.
- **Frontend:** `/admin/user` placeholder.
- **Why it matters:** fine for one owner. It's needed only if the client wants staff accounts (Q6).

**B-9 (Info): Legal product information**
- **Evidence:** `backend/PROGRESS.md` "Legal checks before launch": no allergen, ingredient or net-quantity fields, and `unit` is free text, so prices per kg can't be calculated.
- **Action:** confirm with a Maltese adviser (Q8) before launch. It affects both the data model and the product page.

**No backend gaps found in:**
- **Authorisation:** every admin route checks the role. Customer order reads are filtered by `user` (tested).
- **Validation:** strict Zod schemas on body, query and params; `$`-style operators rejected (tested).
- **Response format:** one success and one error format across all modules.
- **Pagination:** on every list.
- **Indexes:** on every list and filter query. The catalogue tests fail on a full collection scan or an in-memory sort.

---

## 6. API contract mismatches (with file and line references)

| Contract item | Frontend (file:line) | Backend (file:line) |
|---|---|---|
| Login path | `/api/auth/login` (`services/auth.services.ts:13`) | `/api/v1/auth/login` (`app.ts:69`, `routes.ts:39`, `auth.routes.ts:44`) |
| Login response | `{user, message}`, with `result.user.role` (`types/auth.ts:15-17`) | `{success, data:{user}}` or `{success, data:{requires2FA:true}}` (`auth.controller.ts:65,70`) |
| Error message | `data.message` (`services/auth.services.ts:27`) | `error.message`, `error.details` (`backend/src/middlewares/error.middleware.ts`) |
| User shape | `_id, name, email, role` (`types/auth.ts:3-7`) | `id, username, email, role, twoFactorEnabled` (`users/user.service.ts:12-18`) |
| Roles | `customer\|admin\|superadmin` (`types/auth.ts:1`), `user\|admin` (`AuthContext.tsx:15`) | `customer\|admin` (`user.model.ts:3`) |
| Register body | `name, email, password` (`AuthContext.tsx:34`) | `username, email, password` (`auth.schema.ts:46-50`) |
| Product ID in URLs | numeric `id` (`products/[id]/page.tsx:35-39`) | `slug` (`product.routes.ts:28`) |
| Product name | `name` | `nameEn` (+ `nameNp`) |
| Product image | `image: string` | `images: [{url}]` publicly, `[{url, publicId}]` for admin |
| Sale price | `originalPrice` (higher) + `price` | `price` (regular) + `offerPrice` (lower, optional), with `priorLowestPrice` for the EU Omnibus rule |
| Rating | `rating`, `reviews` | `shopRating`, no reviews |
| Money | euros or rupees as decimals, `$` or `Rs.` (`ProductCard.tsx:70`) | integer euro cents |
| Cart item ID | `id: number` (`lib/shop-storage.ts:2`) | `productId`: 24-hex ObjectId string (`order.schema.ts:10`) |
| Checkout delivery | `email, phone, address, city` (`checkout/page.tsx:53-56,127`) | `name, phone, address, locality, note?`; strict, so `email` gets a 400 (`order.schema.ts:24-35`) |
| Order statuses | `PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED, CANCELLED` (`lib/order-storage.ts:2-8`) | `pending, confirmed, packed, out_for_delivery, delivered, cancelled` (`order.status.ts`) |
| Payment status | `PAID, UNPAID` (`lib/order-storage.ts:10`) | `pending, paid, failed, refunded`; only `pending → paid` |
| Payment method | `CASH_ON_DELIVERY, BANK_TRANSFER, MOBILE_WALLET` (`lib/order-storage.ts:39`) | `COD` |
| Order number | `MLT-1001` (`lib/order-storage.ts:57`) | `NG-YYYYMMDD-0001` |
| Category | `name, nameNp, isVisible` (`lib/category-storage.ts:6-8`) | `name, slug, isActive` |

---

## 7. Business-rule inconsistencies

| Rule | Backend (the source of truth today) | Frontend today | Owner |
|---|---|---|---|
| Currency | EUR, integer cents | `$` and `Rs.`, decimals | FE |
| Minimum order | €20.00 subtotal (`MINIMUM_ORDER_NOT_MET`) | none | FE |
| Delivery fee | €5.00 below €30.00, free from €30.00 | flat `50` | FE |
| Delivery area | all of Malta, any locality | Nepali placeholders ("Kathmandu, Lalitpur") | FE |
| Guest checkout | not allowed: login required | allowed in the browser | FE |
| Status path | strict, logged with who made each change; cancel only from `pending` or `confirmed`, which returns the stock | any status at any time | FE |
| Payment | COD; paid only after delivery, once | toggle `PAID`/`UNPAID` any time | FE |
| Prices from the client | rejected (400) | the client works out `deliveryCharge` and `total` | FE |
| Offer pricing | `offerPrice` < `priorLowestPrice` (EU Omnibus) | free `originalPrice` | FE (admin form) |
| Reviews | none; `shopRating` set by the admin | made-up `reviews` counts | FE |

---

## 8. Security and reliability concerns

1. **Demo credentials and plain-text passwords in the browser**
   - **Severity / owner:** High (FE).
   - **Evidence:** `AuthContext.tsx:59-72`, `:115-154`.
   - **Action:** removed by FE-2. I confirmed earlier that they don't match the real admin account.
2. **The admin guard trusts `localStorage`**
   - **Severity / owner:** Medium (FE).
   - **Evidence:** `app/admin/layout.tsx`.
   - **Action:** FE-13. The API itself is protected.
3. **Server components can't see the browser's cookies**
   - **Severity / owner:** Medium (FE).
   - **What happens:** if Next.js server components or route handlers call the API, the browser's cookies aren't sent automatically.
   - **Action:** fetch user-specific data (`/auth/me`, `/orders/*`, `/admin/*`) from the browser, or forward the `cookie` header explicitly.
   - **Public catalogue reads:** these can be server-rendered for SEO. The 300 requests/minute/IP limit applies to the Next.js server's IP; watch it (`backend/PROGRESS.md` Known Limits).
4. **Cookie domain in production**
   - **Severity / owner:** Medium (Joint).
   - **Development:** `localhost:3000` and `localhost:4000` are the same site, so `SameSite=Lax` cookies work.
   - **Production:** the site and API must share a parent domain (e.g. `shop.example.mt` + `api.example.mt`), with `COOKIE_DOMAIN` set (`documentV1/architecture.md` §8). Different domains would break login.
5. **Double submit**
   - **Severity / owner:** Medium (FE).
   - **What happens:** without the `Idempotency-Key` header and a disabled button, a double click still places two orders.
6. **CSP and security headers on the frontend**
   - **Severity / owner:** Medium (FE).
   - **Action:** a policy was tested but not applied (`FRONTEND_PROGRESS.md`).
7. **No frontend tests**
   - **Severity / owner:** Medium (FE).
   - **What's there:** CI runs only lint and build for the frontend. The backend has 165 + 7 tests.
   - **Action:** at least a smoke test of the checkout flow once it's connected (see the joint tasks).
8. **Rate limits**
   - **Severity / owner:** Low (Joint).
   - **What happens:** checkout allows 10 placed orders per 15 minutes per IP, and repeated `Idempotency-Key` requests count toward that.
   - **Action:** show a clear message on 429.

---

## 9. Recommended API contract changes

The current contract is consistent and should stay. The frontend adapts to it. The only additions suggested are **additive and optional**, and each needs a business decision first:

| Change | Type | Decision |
|---|---|---|
| `GET /products?sort=newest\|price_asc\|price_desc&minPrice=&maxPrice=` | additive query params | Q1 |
| `GET /products?onSale=true` | additive query param | Q2 |
| `PATCH /auth/me {username}` and `POST /auth/change-password` | new endpoints | Q3, Q4 |
| `nameNp` on categories | additive field | Q5 |
| Public `inStock`/`lowStock` instead of `stock` | changes the response | Q7 |

No existing endpoint, field or response shape needs to change.

---

## 10. Implementation roadmap

| Phase | Work | Owner | Depends on |
|---|---|---|---|
| 0 | Merge PR #13; commit the CORS change and its tests; run the placeholder product seed | BE | — |
| 1 | API client, `.env.local`, types from the contract, error handling | FE | 0 |
| 2 | Auth: login, register, `/auth/me`, refresh, logout, 2FA step; delete the demo accounts | FE | 1 |
| 3 | Catalogue: products (paginated, search, category filter, by slug), featured, categories; one EUR formatter | FE | 0 (data), 1 |
| 4 | Cart → checkout: `POST /orders` with `Idempotency-Key`, the delivery fields, the minimum and fee preview, error handling | FE | 2, 3 |
| 5 | My Orders: list, detail, status timeline | FE | 4 |
| 6 | Admin: stats, orders (status path, delivery date, mark paid), products and categories CRUD, signed image upload | FE | 2, 0 |
| 7 | Decided extras: sort and price filter, offers filter, profile and password, category `nameNp` | BE then FE | Q1 to Q5 |
| 8 | Loading, empty and error states; then the `UX_REVIEW.md` work | FE | 3 to 6 |
| 9 | Joint end-to-end testing; CSP applied; production domains and cookies | Joint | 1 to 8 |

---

## 11. Dependencies and blockers

| Blocker | Blocks | Owner |
|---|---|---|
| No products in the development database | catalogue, cart and checkout testing | BE (B-2) |
| PR #13 not merged | upload limits, CI on `main` | BE (needs your approval to merge) |
| CORS `allowedHeaders` uncommitted | explicit `Idempotency-Key` permission on `main` | BE |
| Real Cloudinary account values in `backend/.env` | testing image upload end to end | BE (set locally; never committed) |
| Google OAuth client ID not set | Google sign-in | BE/Client |
| Brand and domain undecided | production cookie domain, CSP origins, metadata | Client |
| Written design approval missing (`documentV1/rules.md`) | final UI work | Client/FE |

---

## 12. Questions for a business decision

1. **Q1. Sorting and filtering.** Should customers sort by price and filter by maximum price? "Most popular" needs sales data the shop doesn't track yet.
2. **Q2. Offers page.** Keep a dedicated offers page? If so, the backend adds an `onSale` filter.
3. **Q3. Customer profile.** Can customers edit their name? Should phone and address be saved for next time? v1 collects them with each order.
4. **Q4. Change password while logged in.** Needed for v1, or is "forgot password" enough?
5. **Q5. Category Nepali names and product badges.** Bilingual category names? Badges worked out from the data ("Sale", "Featured") rather than typed in freely?
6. **Q6. Scope extras.** Keep the wishlist and the admin users page? Both are outside PRD v1, so they would be paid change requests.
7. **Q7. Stock visibility.** Show exact stock numbers to customers, or only in stock, low stock and out of stock?
8. **Q8. Legal product information.** Ingredients, allergens, net quantity, and unit prices such as per kg. Which fields does the client's Maltese adviser require?
9. **Q9. Brand and domain.** "NepaliBazar" is provisional. Its final form decides the production domains, the cookie domain and the CSP.
10. **Q10. Delivery rules.** Confirm that €20 minimum and €5 delivery below €30 (free from €30), across all of Malta, are still final. They're constants in `order.service.ts:15-17`.

---

## Task lists

### 1. Backend developer tasks
1. Get approval and merge PR #13. Commit the CORS `allowedHeaders` change and its tests in a separate PR.
2. Write and run the development-only placeholder product seed: categories, products in cents, offers, featured products, images.
3. Confirm `CLOUDINARY_*` and `GOOGLE_CLIENT_ID` work locally, so the frontend can test uploads and Google sign-in.
4. Once Q1 and Q2 are decided: add `sort`, `minPrice`/`maxPrice` and `onSale` to `GET /products`, with indexes and tests.
5. Once Q3 and Q4 are decided: add `PATCH /auth/me` and `POST /auth/change-password` (bump `tokenVersion`, rate limit), with tests.
6. Once Q5 and Q7 are decided: add category `nameNp`, and/or public `inStock` and `lowStock`.
7. Keep `backend/PROGRESS.md` → "API So Far" up to date as the single contract reference.

### 2. Frontend developer tasks
1. Add `.env.local` and a single `api()` client: `/api/v1` prefix, `credentials:"include"`, JSON, the standard error format, and refresh-on-401.
2. Write the types from the backend contract: user, product, category, order, pagination and errors.
3. Rebuild auth on the API: login with the 2FA step, register, `/auth/me`, logout, forgot and reset password. Delete the demo accounts and passwords stored in `localStorage`.
4. Connect the catalogue: paginated products, search, category filter, featured, product page by `slug`, categories. Use one EUR formatter from cents.
5. Connect checkout:
   - send `items` + `delivery{name, phone, address, locality, note?}`, with no prices
   - send an `Idempotency-Key` and disable the button while submitting
   - preview the minimum and the fee
   - handle `ITEMS_UNAVAILABLE`, `MINIMUM_ORDER_NOT_MET` and 429
   - require login, keeping the cart.
6. Connect My Orders: list, detail, status timeline from `statusHistory`, estimated delivery date.
7. Connect the admin:
   - stats
   - orders (next allowed status only, delivery date, mark paid after delivery)
   - product and category CRUD
   - the signed Cloudinary upload with the size and type check
   - the guard via `/auth/me`.
8. Add loading, empty and error states. Then work through `UX_REVIEW.md` and apply the tested CSP.

### 3. Joint integration and testing tasks
1. Agree the answers to Q1 to Q10 with the client, and record them in `documentV1/memory.md` and `backend/PROGRESS.md`.
2. Contract check: for each endpoint the frontend uses, compare a real response against the frontend types, using the seeded data.
3. End-to-end test against the development API:
   - register, log in, let the session expire and refresh, log out
   - place orders below €20 (rejected), between €20 and €30 (€5 fee) and €30 or more (free)
   - double-click "Place order" (one order)
   - order an out-of-stock item (409)
   - admin: move an order through every status, set a delivery date, mark it paid
   - a customer opening `/admin` gets a 403 from the API.
4. Test image upload with a real Cloudinary account: a file over 5 MB, a GIF, and a normal JPG.
5. Before production:
   - choose domains sharing a parent domain, and set `COOKIE_DOMAIN`, `CLIENT_URL` and the CSP origins
   - check cookies over HTTPS
   - add a frontend checkout smoke test to CI.
