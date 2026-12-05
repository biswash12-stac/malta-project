# Project Memory

Paste this at the start of every AI session. Update it at the end of every phase.

## Project Summary
Nepali grocery e-commerce site for a Nepali client in Malta. Customers order and pay by cash on delivery, and track order status. Admin manages products and orders.

## Related Docs
`PRD.md`, `SRS.md`, `architecture.md`, `rules.md`, `design.md`, `phases.md`, `backend-structure.md`

## Stack
- Frontend: Next.js (App Router, TypeScript)
- Backend: Express.js (TypeScript)
- Database: MongoDB + Mongoose
- Auth: JWT in httpOnly cookie
- Validation: zod
- Images: Cloudinary

## Key Decisions
- COD only in v1; payment provider interface prepared for digital payment later.
- Money stored as integer cents, currency EUR.
- Orders store snapshots of product name and price.
- Strict order status state machine; every change logged in statusHistory.
- Products are soft-deleted.
- Admin created by seed script only.
- Login cookie is `SameSite=Lax`; site and API share one parent domain.
- Budget and scope agreed and frozen; new features are change requests.

## Enums
- Order status: `pending`, `confirmed`, `packed`, `out_for_delivery`, `delivered`, `cancelled`
- Payment method: `COD` (CARD later)
- Payment status: `pending`, `paid`, `failed`, `refunded`
- Roles: `customer`, `admin`

## Current Status
- Current phase: Phases 5 (public frontend) and 6 (admin dashboard) are in progress. Phases 2, 3 and 4 are completed. Phase 6's backend (`GET /admin/stats`, FR-18) is done, merged in PR #10 and tagged `phase-6`; the admin dashboard pages are still open (frontend work).
- Done: Phase 2 (backend foundation, user model, auth routes, JWT cookie, role middleware, admin seed, automated auth tests) and Phase 3 (category and product APIs, indexes, `validateRequest`, signed Cloudinary uploads), merged in PRs #5, #6 and #7; Phase 4 (orders), merged in PR #8; Phase 6 backend (admin stats), merged in PR #10.
- Auth upgrade (access and refresh tokens, password reset, email 2FA, Google login) is merged in PR #7. Real password reset and 2FA emails are tested. Google sign-in still needs a client ID and a live test.
- Phase 4 order API has automated tests, and checkout was tested in Postman on Atlas. `GET /admin/stats` has automated tests only.
- Tests: the node:test suite (`npm test`) plus Jest and Supertest (`npm run test:jest`, `backend/tests/jest/`), added in PR #11. Both use in-memory MongoDB and never reach Atlas, Gmail or Cloudinary.
- Next: build the admin dashboard pages (frontend), try `GET /admin/stats` in Postman on Atlas, and test Google sign-in. The 100 placeholder products are already seeded on the dev database (`npm run seed:dev`). Remaining whole-repo audit findings are in `backend/PROGRESS.md`. Security audit code fixes are done; separating production secrets is a launch task (see `backend/PROGRESS.md`).
- Branch state (2026-11-17): PRs #11 to #14 are merged. PR #14 (`feature/lifecycle-and-seed`) was merged on 2026-11-16 as merge commit `4f4f260`; nothing is deployed. It brought the upload lifecycle, security fixes and dev seed (`34e2afb`), A-01 with its review follow-ups (`e18e27a`), a Jest fixture fix (`deba14c`) and docs (`97be2be`, `ba2502d`). CI passes on `main` at `4f4f260` (run `43933301126`); details in `backend/PROGRESS.md`. Open items, audit status and decisions are in `backend/PROGRESS.md` (Still To Do) and `SECURITY_AUDIT.md` §10–§11. PR #15 (frontend: checkout and the products and categories pages, still on local data) was merged on 2026-11-18 as `007911a`; local `main` is synced to it.
- Frontend API foundation (Phase 1, 2026-11-18): written by the backend developer on request, **uncommitted, awaiting the frontend developer's review**.
  - Contents: `frontend/types/api.ts`, `frontend/lib/api/` (`client.ts`, `server-request.ts`, `server.ts`), 17 tests (`npm test`), `frontend/.env.example`.
  - Checks on 2026-11-18: tests, tsc, lint and build pass.
  - No page uses it yet. Details and open items are in root `FRONTEND_PROGRESS.md`.
  - Phase 2 (auth, 2026-11-18): done on the real API, uncommitted, awaiting review.
    - Includes the new `/reset-password` page, the 2FA switch in settings, and removal of the demo accounts.
    - 33 unit tests, and 7 integration tests against the real backend on an in-memory database, pass. No browser test.
  - Phases 3–6 (2026-11-19): catalogue, cart and checkout, My Orders and admin are done on the real API, uncommitted, awaiting review.
    - 61 unit tests and 29 real-backend integration tests pass (in-memory database). No browser test, and no real Cloudinary upload.
    - Details in `FRONTEND_PROGRESS.md`.
  - Browser run (2026-11-21): the full flow passed in a real browser on an isolated local stack. The admin page padding and the catalogue overflow were fixed (uncommitted). Mobile navigation, font, brand name and footer links are open (`FRONTEND_PROGRESS.md`).
  - UX round (2026-11-21, user-authorized while the frontend developer is away): a mobile menu, mobile header, carousel, pager, focus ring, admin drawer, cart and register improvements, in the same visual style (uncommitted; `FRONTEND_PROGRESS.md`).
  - Pending: browser verification of the 2026-11-21 MVP repair and UI/UX phase; real email delivery (SMTP settings, owner approval); a real Cloudinary upload; client decisions on the brand name, font and footer pages; whether to add a custom 404 page; and decisions Q3, Q4, Q6 and Q7.
- Blocked: backend ESLint (no TypeScript 7 support yet). Frontend coding needs written design approval (Phase 1), and no approval is recorded yet.

## Open Questions for Client
- Who provides product photos and descriptions? (The developer will seed 100 placeholder products; the client updates images in the admin dashboard.)
- Pending client decisions: at most two active unpaid orders per customer, newsletter consent, GDPR retention, Google sign-in, and the format for a bulk import of about 1,000 products (a spreadsheet is recommended). Details: `backend/PROGRESS.md` → Still To Do → Decisions needed from the client.

## Change Log
| Date | Change | Reason |
|---|---|---|
| 2026-11-06 | Use envalid (not zod) for env, bcryptjs (not bcrypt) | Already in the code; envalid suits env checks, bcryptjs needs no native build |
| 2026-11-06 | Removed `async-handler.ts` | Express 5 handles async errors itself |
| 2026-11-06 | Backend has no ESLint for now | `typescript-eslint` does not support TypeScript 7 |
| 2026-11-06 | Site and API must share a parent domain | Next.js middleware can't otherwise read the login cookie |
| 2026-11-06 | Tests use in-memory MongoDB | Tests never touch a real database |
| 2026-11-06 | Products get nameEn + nameNp, offerPrice and an admin-set shopRating | Backend developer's decision; no customer review system in v1 |
| 2026-11-06 | Signed direct uploads to Cloudinary, replacing the Multer plan | Secret stays on the server; files never pass through the API; no extra packages |
| 2026-11-06 | Auth upgrade: access and refresh tokens, password reset, email 2FA, Google login | Backend developer's decision, outside the frozen PRD section 5; tell the client if it's a paid change |
| 2026-11-06 | 2FA login uses a pending httpOnly cookie, not `userId`; reset token goes in the body, not the URL | Hides internal IDs; request logs record URLs |
| 2026-11-06 | Google sign-in removes the password and sessions of an unverified customer account | Stops takeover by someone who registered the victim's email first |
| 2026-11-06 | Added general and per-account rate limits; common passwords rejected; JSON bodies only; `NODE_ENV` required | Security audit fixes |
| 2026-11-06 | Added `tokenVersion`; logout ends sessions on every device | Stolen tokens can now be cancelled |
| 2026-11-06 | Admin seed refuses customer emails and passwords under 12 characters | Stops an attacker gaining admin by registering the owner's email first |
| 2026-11-06 | `TRUST_PROXY_HOPS` is required in production | A wrong fixed value let clients fake their IP and dodge rate limits |
| 2026-11-06 | `averageRating` renamed `shopRating` | "Average" implies customer reviews, which could mislead under EU consumer rules |
| 2026-11-06 | Offers store `priorLowestPrice` from a 30-day price history | EU Omnibus Directive: reductions must reference the lowest recent price |
| 2026-11-06 | Product slugs don't change on rename | Keeps bookmarks and Google links working |
| 2026-11-06 | Hiding a category hides its products publicly | Customers shouldn't reach products from a hidden category; product records stay unchanged |
| 2026-11-06 | Category slug follows its name | Keeps names unique through the slug's index |
| 2026-11-06 | Product images store `{url, publicId}` | Cloudinary needs the id to delete replaced images |
| 2026-11-06 | Register takes username, email, password; no phone on the account | Simpler signup; phone is still collected per order at checkout (FR-9) |
| 2026-11-07 | Ordering requires login; `Order.user` is required; no guest tracking | Developer's decision for v1, replacing the optional guest flow |
| 2026-11-07 | €20.00 minimum order; €5.00 delivery below €30.00, free from €30.00; all of Malta, any locality | Client's final business rules |
| 2026-11-07 | Order items also store `unitSnapshot` | The name and price alone don't say what size was bought, and `unit` can change later |
| 2026-11-07 | Checkout limited to 10 placed orders per 15 minutes per IP | Unpaid orders hold back stock, so this limits deliberate draining |
| 2026-11-13 | `GET /admin/stats`: revenue counts delivered or paid orders; "today" follows Malta's calendar | FR-18, developer's rule |
| 2026-11-13 | Jest and Supertest added alongside node:test, with SWC instead of ts-jest | ts-jest doesn't support TypeScript 7; the existing node:test tests stay as they are |
| 2026-11-14 | Cloudinary files are deleted only by the cleanup job, via tickets (uploads, removed and rejected images). Saves only claim tickets, and nothing deletes during a request | Removes the race where an edit's immediate delete could break another product's image (R-11). No backfill for images already on products |
| 2026-11-15 | 2FA guesses are limited per account: at most 5 in a fixed 15-minute window (`twoFactorWindowStart`). A new code doesn't reset them; a correct code does (A-01, `e18e27a`, merged in PR #14) | Logging in again sent a new code with the count reset, which let someone with the password make about 4 guesses a minute |
| 2026-11-18 | Frontend API client:<br>• browser calls use `apiFetch` with `credentials: "include"`<br>• Server Components use `serverApiGet`, GET only, forwarding only `access_token`, with no redirects<br>• tests use Node's built-in runner (`.ts` imports via `allowImportingTsExtensions`) | Cookies stay httpOnly and go only to the API origin. Server writes would carry no `Origin` and bypass the backend's Origin check. No new test dependency |
| 2026-11-18 | Client decisions:<br>• sort and price filter hidden until the backend supports them (Q1)<br>• `/offers` waits for a proposed `onSale` backend filter (Q2)<br>• preferred delivery time sent inside `delivery.note` (Q11)<br>• wishlist kept in the browser as snapshots, re-checked against the API<br>• free-text badges removed (Q5) | Keeps the backend contract unchanged; the offers filter is a separate, approved-first change |
| 2026-11-19 | Checkout uses one `Idempotency-Key` per checkout, kept through edits until an order is placed | A new key per edit could place a duplicate cash-on-delivery order after a lost answer, because the backend normalises phone numbers. A refused attempt doesn't bind the key (integration test) |
| 2026-11-21 | Owner decisions after manual testing:<br>• `GET /products?onSale=true` approved and built; offers move from the navbar to a home page section; `/offers` redirects there<br>• search also matches the start of any word in either name (approved backend change)<br>• one deeper green (`green-700`) for buttons and green text on light surfaces, for WCAG AA; the bright `#35C477` stays for dark surfaces and decoration<br>• the stack stopped for low memory stays stopped until the owner says so | The client wanted real offers on the home page; partial matching needs the backend; white text on `#35C477` is about 2.3:1 |

## Working Rules Reminder
Follow `rules.md`. Do not add features outside `PRD.md`. Keep controllers thin and services smart.
