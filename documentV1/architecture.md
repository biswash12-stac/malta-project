# Architecture

## 1. High-Level
```
Browser → Next.js (SSR + client components) → Express REST API → MongoDB
                                                   └→ Cloudinary (images)
```
Frontend and backend deploy separately.

## 2. Backend Layers
Route → Controller → Service → Model.
- Controllers: HTTP only (read request, call service, send response).
- Services: business rules (stock check, order numbering, status transitions).
- Models: MongoDB access via Mongoose.
- No business logic in routes.

## 3. Frontend (Next.js App Router)
- Public: `/`, `/products`, `/products/[slug]`, `/cart`, `/checkout`, `/orders/[id]`, `/login`, `/register`
- Admin: `/admin`, `/admin/products`, `/admin/orders`, `/admin/orders/[id]`, `/admin/categories`
- Route protection: middleware + server-side role check.
- Data: server components for catalog (SEO); client fetch for mutations.

## 4. Auth Flow
1. Login → backend sets two httpOnly cookies: `access_token` (15-minute JWT) and `refresh_token` (7 days, random, stored only as a hash in `RefreshSession`). With 2FA on, it sets only a 10-minute pending cookie until the emailed code is confirmed.
2. Frontend sends credentials with every request.
3. Backend auth middleware verifies token and loads the user from the DB, so a role change applies at once; admin routes also require role = admin.
4. When a request gets a 401, the frontend calls `POST /auth/refresh` once and retries. Each refresh replaces the refresh token. A replaced token used again after a 10-second grace period counts as theft and ends all of that user's sessions.
5. Access tokens and sessions carry the user's `tokenVersion`. Logout, password reset and the admin seed increase it, which cancels all of that user's tokens at once, so logging out on one device logs out every device.

**Cookie and domains:** all cookies are `httpOnly` and `Secure` in production. The access cookie is `SameSite=Lax`; the refresh and pending cookies are `SameSite=Strict` and sent only to auth routes. Host the site and API on one parent domain (`shop.com` and `api.shop.com`) and set `COOKIE_DOMAIN=.shop.com`. Next.js middleware can only see the cookie this way, so route protection fails if the API stays on a separate `*.onrender.com` address. Lax also blocks cross-site POST requests from carrying the cookie, which is the CSRF protection.

## 5. Order Creation Flow
1. Client sends items (productId, qty) + delivery details.
2. Server loads products, checks active + stock, recomputes prices.
3. Server creates order (status pending, COD) and decrements stock in one transaction. MongoDB transactions need a replica set: Atlas has one, but a plain local `mongod` does not, so develop against Atlas and test with `MongoMemoryReplSet`.
4. Returns order number; client shows confirmation.

## 6. Order Status State Machine
```
pending ──► confirmed ──► packed ──► out_for_delivery ──► delivered
   │            │
   └────────────┴──► cancelled (stock restored)
```
Enforced in the order service only. Every change is logged in statusHistory.

## 7. Payment Extensibility
Define a `PaymentProvider` interface: `createPayment(order)`, `verifyPayment(payload)`, `refund(order)`.
- v1: `CodProvider` (no-op, payment stays pending until delivery).
- Later: add `StripeProvider`, register it in `payment.registry.ts`, add a webhook route.
- Order schema already has paymentMethod and paymentStatus, so no migration needed.

## 8. Deployment
- Frontend: Vercel
- Backend: Render / Railway / small VPS
- Database: MongoDB Atlas
- Images: Cloudinary, with signed direct uploads. The backend signs each upload for the `products` folder and allowed image formats, the browser sends the file to Cloudinary, and the API secret never leaves the server. Removed, replaced and rejected images are queued and later deleted by the cleanup job, never during a request.
- HTTPS only; separate env variables per environment.
- Production uses its own database, database user and `JWT_SECRET`. Set them only on the hosting server, never in a local `.env` or a folder synced to OneDrive or similar.
- Rate limits: 300 requests per minute per IP across the API (health check excluded), 20 attempts per 15 minutes per IP shared by register, login, Google login, password reset and the five 2FA routes (one counter per IP, not one per route), and 10 failed logins per 15 minutes per account. Next.js server rendering sends requests from one server IP, so watch the general limit after launch.
- Set `NODE_ENV=production`, `CLIENT_URL`, `COOKIE_DOMAIN` and `TRUST_PROXY_HOPS` on the backend host.
- `TRUST_PROXY_HOPS` is the number of proxies in front of the API, and the server won't start in production without it. Check the chosen host's documentation: too high lets clients fake their IP and dodge rate limits, and too low puts all users under one limit.

### Production security checklist (added 2026-11-13)
- Upload lifecycle: each signature covers one file at a server-chosen `public_id` and records an upload ticket. A product save only claims its images' tickets. An hourly job in the API (with a MongoDB lease lock) settles the tickets. It deletes files left unattached for over 24 hours, and images an edit removed or the size and format check rejected (after a 15-minute grace period). It never deletes an image a product uses. Orders, products and users never expire. See `backend/API.md` → Data lifecycle.
- Product images: the backend checks each new image with Cloudinary before a product can use it: 5 MB at most (`UPLOAD_MAX_BYTES`), and a stored format of JPG, PNG or WebP. Rejected files are queued for the cleanup job. The upload signature also gives the browser the limit, so it can refuse a file before uploading.
- Frontend: send a Content-Security-Policy and the other security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) from `next.config.ts`. Next.js needs inline scripts unless pages render per request with a nonce, so the policy allows `'unsafe-inline'` scripts but limits scripts, images, connections and framing to known origins. Check it in the browser before launch.
- CI: `.github/workflows/ci.yml` runs the backend type check, both test suites, and the frontend lint and build on every PR and on every push to `main`. It needs no secrets.
- MongoDB Atlas, set up by the developer in the Atlas console:
  - [ ] A production database user just for the API, not the development user. Built-in role `readWrite` on the production database only, never `atlasAdmin` or `readWriteAnyDatabase`. A long random password.
  - [ ] Network access: only the API host's outgoing IP addresses. If the host has no fixed IP, `0.0.0.0/0` is the usual compromise, and it makes the strong password and rotation essential.
  - [ ] Backups: the free M0 tier has no automated backups. Use a paid tier with Cloud Backup, or a scheduled `mongodump` to separate storage. Test a restore before launch, and then every few months.
  - [ ] Connection string: a `mongodb+srv://` address with the database name, set only as an environment variable on the host. Rotate the password when anyone with access leaves, or if it may have leaked. The app already hides it in logs.
  - [ ] Monitoring: turn on Atlas alerts for connections and unusual activity, require 2FA for Atlas accounts, and keep the project member list short.

### Production operations (planned, not started)
Decide these with the hosting choice, and check each one off before launch.
- [ ] Automatic restarts: the host restarts the API if it crashes or fails its health check (`/api/v1/health`, `/api/v1/health/ready`). On a fatal error the API exits instead of running half-broken.
- [ ] Monitoring and alerts: uptime checks on the readiness probe, and log alerts. Which logs to alert on is listed in `SECURITY_IMPLEMENTATION_PLAN.md` P3.
- [ ] Database backups with a tested restore (see Backups above).
- [ ] Deployment rollback: know how to redeploy the previous version on the chosen host, and keep database changes backward compatible so a rollback is safe.
- [ ] DNS recovery: who controls the domain and DNS records, where the records are written down, and the login and 2FA for the registrar.
- [ ] Customer-facing outage handling: what customers see when the site or API is down (a maintenance page or message), and how pending orders are communicated.
- [ ] Incident response: who is contacted, how secrets are rotated after a leak, and a short written runbook.

### Database indexes in production (added 2026-11-28)
Production never builds indexes or collections on its own: `autoIndex` and `autoCreate` are off when `NODE_ENV=production` (`src/config/db.ts`). On startup it only **checks** (read-only `listIndexes`) that every index the schemas declare exists with the same options, and refuses to start if one is missing or different. Development and tests still build indexes automatically.
- **Report (read-only, the default):** `npx tsx --env-file=<env file> src/scripts/db-indexes.ts`. Exit code 0 ready, 2 missing, 3 different options, 1 error.
- **Create the missing ones (a deliberate, reviewed step):** add `--apply --database=<database name>`; the name must match the database the connection points at, or nothing is created. It only creates missing indexes. It never drops, rebuilds or changes an index: indexes with different options and indexes no schema declares are reported for a person to decide.
- [ ] Before the first deployment, and before any deployment that adds an index: run the report against the production database, review it, then run `--apply` deliberately (large collections build in the background; check the build finished before deploying the new version).
- [ ] An index with different options (for example a unique index that can't be built because of duplicates) is fixed by hand after looking at the data; never by dropping it automatically.

## 9. Backend File Structure
See `backend-structure.md`.

## 10. Local Development (added 2026-11-22)

Normal manual development uses a **persistent local database, `malta_dev`**, on Malta's own MongoDB. Accounts, products and orders survive restarts. Automated tests never use it: `npm test` and `npm run test:jest` start their own in-memory MongoDB.

**The database.**
- **Malta's own `mongod`:** the MongoDB 8.0 binary already installed for the Windows service, running as a separate process.
  - Port 27018, `127.0.0.1` only, one-node replica set `rs0`.
  - Data in `%USERPROFILE%\malta-mongo\data`.
- **Why separate:** checkout and order-status changes use transactions, which need a replica set. The `MongoDB` Windows service on 27017 is a standalone server shared with other projects. It is not used or changed (owner's decision, 2026-11-22).
- **Restarts:** it doesn't start with Windows. Run `npm run db:local` once per session. That command is safe to re-run: if the server is up, it only checks it.

**Configuration.**
- **The settings file:** `backend/.env.development.local` (ignored by Git) holds the local settings:
  - `MONGODB_URI` on 127.0.0.1:27018/malta_dev
  - `LOCAL_DB_ONLY=true`
  - `PORT=4000` and `HOST=127.0.0.1` (only this machine can reach the API; `HOST` defaults to `127.0.0.1` outside production and `0.0.0.0` in production)
  - `CLIENT_URL=http://localhost:3000`
  - `SMTP_HOST=127.0.0.1` and `SMTP_PORT=1025`: the local Mailpit inbox (see Email below)
  - local-only JWT and 2FA secrets.

  It has no Cloudinary settings, so image upload is unavailable. With `SMTP_HOST` empty, development prints emails to the backend log instead of sending them.
- **Safeguard 1:** the file sets `DOTENV_CONFIG_PATH` to itself, so `backend/.env` (Atlas, real SMTP and Cloudinary) is **not loaded at all** by the `*:local` scripts.
- **Safeguard 2:** `LOCAL_DB_ONLY=true` makes the backend and every script that loads its configuration refuse to start unless every host in `MONGODB_URI` is 127.0.0.1, localhost or ::1 (`src/config/local-db.ts`). The error message never prints the connection string.
- **To recreate the file on another machine:** copy the keys listed above and generate two 64-character hex secrets. Never paste an Atlas or production value into it.
- **Production is separate:** production and the plain `npm run dev` still read `backend/.env` or the host's environment. `LOCAL_DB_ONLY` defaults to off.

**Daily workflow (from `backend/`, then `frontend/`).**
1. `npm run db:local`: starts or checks Malta's MongoDB.
2. `npm run dev:local`: starts the API on http://localhost:4000 against `malta_dev`.
3. In `frontend/`: run `npx next dev --hostname 127.0.0.1 --port 3000`, with `NEXT_PUBLIC_API_URL=http://localhost:4000`, for example from a `frontend/.env.local` (ignored by Git).
   - **Open it at http://localhost:3000, not `127.0.0.1`:** the Origin check expects exactly `CLIENT_URL`.
   - **Why the `--hostname` flag:** plain `next dev` listens on every interface.

**Email (added 2026-11-27).**
- **Mailpit (default):** run `mailpit --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025`. It was installed with winget. If PowerShell can't find `mailpit`, use `%LOCALAPPDATA%\Microsoft\WinGet\Packages\axllent.mailpit_Microsoft.Winget.Source_8wekyb3d8bbwe\mailpit.exe`. Then `npm run dev:local`. Emails appear at http://127.0.0.1:8025 and go nowhere else.
- **Real Gmail delivery (testing only):**
  - `backend/.env.gmail.local` (ignored by Git) holds only `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` (a Google App Password) and `MAIL_FROM`.
  - Start the API from `backend/` with `npx tsx watch --env-file=.env.development.local --env-file=.env.gmail.local src/server.ts`.
- **How the files combine** (tested with dummy files):
  - the later file overrides only the keys it contains
  - a missing file stops startup
  - a variable already set in the shell beats both files.

  Never load the Gmail file on its own: without `DOTENV_CONFIG_PATH`, dotenv would fill the gaps from `backend/.env` (Atlas).
- **TLS:** port 465 means `secure: true` in `mailer.ts`, so TLS is on from the first byte. Port 587 would also need `requireTLS`.
- **Reset links** point at `CLIENT_URL` (`http://localhost:3000` locally), so open them on this PC.

**Seeding (safe to repeat).**
- **`npm run seed:local`:** adds the development catalogue (14 categories, 100 products). It inserts only what is missing, matched by slug, and never updates or deletes, so a second run adds nothing. It never touches users or orders. Products have no images, and the shop shows its placeholder.
- **The local admin is created once** with the project's own mechanism: `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12 or more characters) set in the shell, then `npm run seed:local-admin`. Re-running it **resets that admin's password and ends its sessions** (it is also the reset tool), so run it only when that is what you want. Registration can never create an admin.

**Client catalogue (`seed data/ASHOK.ods`, added 2026-11-22).**
- **Commands:**
  - `npm run import:local-client -- --dry-run` prints the plan and writes nothing.
  - `npm run import:local-client` imports.
- **Local only:** it runs only with `LOCAL_DB_ONLY=true`.
- **Reading the file:** it reads the spreadsheet at run time, so no client data is copied into tracked files. It never prints the sheet's shop and contact rows.
- **Insert-only:** a product that already exists is never updated, so re-running it never resets stock or prices.
- **Rules** (`src/scripts/client-catalog/ashok-plan.ts`):
  - names exactly as the client wrote them
  - the Nepali name equals the original name until a translation exists
  - prices converted to exact cents
  - the unit taken from the size in the name, or `1 item` (flagged)
  - placeholder stock of 20 (test data, **not** client inventory)
  - rows without a price skipped
  - tobacco excluded
  - alcohol imported **hidden** (`isActive: false`) until the legal and age-verification review
  - a slug that a generated product already owns is reported as a conflict, not forced.
- **It stops before writing** if a row has no category or an unreadable price.
- **Telling products apart:** client products are the ones whose slug matches a row of the spreadsheet. There is no schema change.

**Backups.**
- `npm run backup:local` writes one Extended JSON file per collection, plus a manifest with counts and SHA-256 checksums, to `%USERPROFILE%\malta-dev-backups\malta_dev-<timestamp>\`. It re-reads every file to check the counts, never overwrites a folder, and refuses a non-local database.
- The folder is outside the repository and OneDrive, because backups contain password hashes. MongoDB Database Tools (`mongodump`) aren't installed, which is why this script exists.

**Checking which database the backend really uses.**
- **The start-up log:** `npm run dev:local` logs "MongoDB connected", and a misconfigured URI stops it with the `LOCAL_DB_ONLY` error.
- **Live connections** (PowerShell): `Get-NetTCPConnection -OwningProcess <backend pid> -State Established`. Every remote address must be `127.0.0.1:27018`, or loopback (`::1`, `127.0.0.1`) for browser calls.

**Things to avoid.**
- **The plain scripts read `backend/.env`:** `npm run dev`, `seed:dev` and `seed:admin` load it, and it targets Atlas. Use the `*:local` scripts for local work.
- **No seed script against Atlas or production:** never run one there (A-07 in `SECURITY_AUDIT.md` §11; `LOCAL_DB_ONLY` covers the local scripts).
