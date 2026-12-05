# API Contract

Verified against the source on branch `feature/lifecycle-and-seed` (base `main` at `76455f4`), 2026-11-13. This is the reference for frontend integration. `backend/PROGRESS.md` keeps the short route list.

## Basics

- **Base URL:** `http://localhost:4000/api/v1` in development (`src/app.ts`, `src/routes.ts`).
- **Bodies:** JSON only (`Content-Type: application/json`), 32 KB at most. Other content types aren't read.
- **CORS:** one origin, `CLIENT_URL`, with credentials. Send every request with `credentials: "include"`.
- **Money:** integer euro cents (`2000` = €20.00). The server works out every price, fee and total. Sending a price on checkout returns a 400.
- **IDs:** MongoDB ObjectIds as 24-character hex strings. Products are looked up publicly by `slug`.
- **Pagination:** `?page=` (1 to 10,000, default 1) and `?limit=` (1 to 50, default 20). Responses include `pagination: { page, limit, total, totalPages }`.
- **Unknown fields:** query parameters and strict bodies reject unknown fields with a 400. That includes operator-style keys such as `price[$ne]`.
- **Headers on every response:** `X-API-Version: 1.0.0`, `Cache-Control: no-store` (nothing may be cached, since responses can hold personal or admin data), plus helmet's security headers.
- **Origin check on writes:**
  - `POST`, `PUT`, `PATCH` and `DELETE` requests that send an `Origin` header must come from exactly `CLIENT_URL`'s origin (same scheme, host and port). Any other origin, including `null`, gets 403 `FORBIDDEN` before anything runs.
  - Requests without `Origin` are allowed: browsers always send one, so those come from curl, Postman or a server, which can't carry a user's cookies.
  - Reads are never checked.
- **Logging:** request logs record only the method, the path without its query string, and the status. They never include headers, cookies, query strings or bodies.

### Response format

```json
{ "success": true, "data": { ... }, "message": "optional" }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid input", "details": { "field": ["reason"] } } }
```

Validation errors put field messages in `details`. Errors about the input as a whole go under `details._form`.

| Code | Status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | invalid body, query or params |
| `BAD_REQUEST` | 400 / 413 | broken JSON, or a body over 32 KB |
| `MINIMUM_ORDER_NOT_MET` | 400 | subtotal below €20.00; `details: { minimum, subtotal }` |
| `UNAUTHENTICATED` | 401 | no valid login cookie, or a wrong email or password |
| `FORBIDDEN` | 403 | logged in, but not an admin |
| `NOT_FOUND` | 404 | missing resource or route |
| `CONFLICT` | 409 | duplicate (e.g. email, category name, product English name), or a product edit made from a stale copy after someone else changed its images (reload and retry) |
| `ITEMS_UNAVAILABLE` | 409 | checkout or order-edit stock problem; `details.items: [{ productId, available }]` |
| `PRICES_CHANGED` | 409 | checkout: a line's `price` (the unit price the customer was shown) differs from the current price. Nothing is ordered or reserved, and the `Idempotency-Key` stays free. `details: { items: [{ productId, shownPrice, currentPrice }], subtotal, deliveryFee, total }` at today's prices; send the order again with the new prices to confirm (added 2026-11-29, R-09) |
| `ORDER_NOT_EDITABLE` | 409 | the customer tried to change or cancel an order they no longer can; `details.reason`: `"expired"` (60 minutes passed) or `"status"` (no longer `pending`, with `details.status`) |
| `INVALID_STATUS_TRANSITION` | 409 | an order status change outside the allowed path |
| `IDEMPOTENCY_KEY_REUSED` | 422 | the same `Idempotency-Key` sent with a different cart |
| `UPLOAD_EXPIRED` | 409 | a product save uses an image the cleanup job currently holds for deletion: while it deletes the file, and for up to 10 minutes after a failed delete (the delete may still complete). Rarely, also when another edit queues that image's removal at the same moment; retrying the save then works. Upload the image again; if the image should still exist, retrying after about 10 minutes also works |
| `RATE_LIMITED` | 429 | see rate limits below |
| `UPLOADS_NOT_CONFIGURED`, `GOOGLE_NOT_CONFIGURED`, `EMAIL_FAILED`, `IMAGE_CHECK_UNAVAILABLE`, `DATABASE_UNAVAILABLE` | 503 | a dependency is missing or down |
| `INTERNAL` | 500 | unexpected error; no details are leaked |

### Sessions (httpOnly cookies, never in response bodies)

| Cookie | Lifetime | Scope |
|---|---|---|
| `access_token` | 15 minutes | `SameSite=Lax`, path `/` |
| `refresh_token` | 7 days, rotated on every refresh | `SameSite=Strict`, path `/api/v1/auth`. Stored only as a hash. A MongoDB TTL index removes expired rows |
| pending 2FA cookie | 10 minutes | `SameSite=Strict`. Only lets the browser finish login with a 2FA code |

- **Production:** all three cookies are `Secure`.
- **After a 401:** call `POST /auth/refresh` once, then retry.
- **Reuse protection:** reusing a replaced refresh token more than 10 seconds after it was replaced ends all of that user's sessions.

### Rate limits

| Limit | Window | Applies to |
|---|---|---|
| 300 requests per IP | 1 minute | the whole API, except `/health` and `/health/ready` |
| 20 attempts per IP | 15 minutes | register, login, Google login, password change (`POST /auth/change-password`), password reset (`POST /auth/reset-password`) and the five 2FA routes (`/2fa/enable`, `/2fa/verify`, `/2fa/disable/request`, `/2fa/disable`, `/2fa/validate`). They share one counter per IP, not one per route |
| 10 failed logins per account | 15 minutes | login |
| 60 per IP | 15 minutes | `POST /auth/refresh` |
| 5 per IP, and 5 per email | 1 hour | `POST /auth/change-password` | login | `{ currentPassword, newPassword }` only; `newPassword` follows the register rules and must differ from the current one | `{ user }` + new cookies. Ends every other session (added 2026-11-29). A wrong current password is a 400 `VALIDATION_ERROR` with `details.currentPassword`, never a 401; an account without a password (Google only) is a 400 too; a parallel change is a 409 |
| `POST /auth/forgot-password` |
| 10 placed orders per IP | 15 minutes | `POST /orders`; rejected attempts don't count |
| 60 per IP | 15 minutes | `POST /admin/uploads/signature` |

## Health

| Method and path | Auth | Response |
|---|---|---|
| `GET /health` | none | `{ status: "ok" }`. No uptime, which would reveal when the in-memory rate limits last reset |
| `GET /health/ready` | none | `{ status: "ready" }`, or 503 `DATABASE_UNAVAILABLE` |

## Auth (`/auth`)

| Method and path | Auth | Body | Success `data` |
|---|---|---|---|
| `POST /auth/register` | none | `{ username (1–100), email, password }`. The password needs at least 8 characters, an uppercase letter (A–Z), a number (0–9) and a special character (not a letter, number or space); at most 72 bytes; common passwords rejected. A 400 lists every unmet rule in `details.password`. Extra fields such as `role` are ignored | 201 `{ user }`, sets cookies |
| `POST /auth/login` | none | `{ email, password }` | `{ user }` + cookies, or `{ requires2FA: true }` + pending cookie |
| `POST /auth/google` | none | `{ credential }` (Google ID token) | same as login |
| `POST /auth/2fa/validate` | pending cookie | `{ code: "123456" }` | `{ user }` + cookies |
| `POST /auth/refresh` | refresh cookie | none | `{ user }` + new cookies |
| `POST /auth/logout` | optional | none | `null`. Clears cookies and ends sessions on every device |
| `GET /auth/me` | login | none | `{ user }` |
| `PATCH /auth/me` | login | `{ username }` only (trimmed, 1–100 characters); any other field is a 400 `VALIDATION_ERROR` | `{ user }`. Changes only the signed-in user's own name (taken from the session); the session stays valid. Email, role and other fields can't be changed here (client decision, 2026-11-22) |
| `POST /auth/forgot-password` | none | `{ email }` | `null`, always 200, emails a 30-minute link |
| `POST /auth/reset-password` | none | `{ token (64 hex), password }`. The password follows the register rules. Login doesn't check them, so older passwords keep working | `null`. Ends all sessions |
| `POST /auth/2fa/enable` | login | none | `null`, emails a code |
| `POST /auth/2fa/verify` | login | `{ code }` | `{ twoFactorEnabled: true }` |
| `POST /auth/2fa/disable/request` | login | none | `null`, emails a code |
| `POST /auth/2fa/disable` | login | `{ code }` | `{ twoFactorEnabled: false }` |

`user` is `{ id, username, email, role: "customer" | "admin", twoFactorEnabled }`. 2FA codes last 10 minutes. Guesses are limited per account, not per code: at most 5 in a fixed 15-minute window, and asking for a new code doesn't reset them. The 5th wrong guess cancels the code and holds back new codes for 15 minutes. A correct code starts the count again. While codes are held back, login still answers `{ requires2FA: true }`, and the enable and disable requests still answer `null`, but no email is sent.

## Categories

| Method and path | Auth | Input | Success `data` |
|---|---|---|---|
| `GET /categories` | none | pagination | `{ items: [{ _id, name, slug, image? }], pagination }`; active categories only, sorted by name. `image` is `{ url }` and only present when the category has one |
| `GET /admin/categories` | admin | pagination | `{ items: [{ _id, name, slug, isActive, image? }], pagination }`; `image` is `{ url, publicId }` |
| `POST /categories` | admin | `{ name (1–100), image? }` | 201 `{ category }`. The slug follows the name; a duplicate name is a 409 |
| `PATCH /categories/:id` | admin | `{ name?, isActive?, image? }` (at least one); `image: null` removes it | `{ category }` |
| `DELETE /categories/:id` | admin | none | `null`. A soft delete: the category and its products are hidden publicly, and reactivating restores them |
| `DELETE /admin/categories/:id` | admin | `{ confirmName }`: the category's exact name (strict body) | `null`. Permanent deletion, added 2026-12-04. Only a category that **no product (active, hidden or archived)** refers to: otherwise 409 `CATEGORY_HAS_PRODUCTS` (`details: { products }`), and nothing changes. Products are never moved, detached or deleted. A name that doesn't match exactly is a 400 (`details.confirmName`); an unknown category is a 404. The image goes through the removal queue (deleted only when nothing uses it). A product saved into the category at the same moment makes the deletion undo itself (409); a product save into a just-deleted category is undone (400 `details.category`). The schema has no subcategories |

- **Category image (added 2026-11-29):** `{ url, publicId }` of a file uploaded with a **category** signature (`POST /admin/uploads/signature` with `{ "purpose": "category" }`): `publicId` is `categories/<name>`, and `url` follows the same canonical rule as product images. A category refuses a `products/` image and a product refuses a `categories/` one, so changing one never affects the other. A new image gets the same checks as a product image (format, `UPLOAD_MAX_BYTES`, 6,000 × 6,000 pixels; 400 with `details.image`, 503 if Cloudinary can't be reached). A replaced or removed image is queued and deleted by the cleanup after the 15-minute grace period, never straight away; the cleanup keeps any file a product **or** a category uses.

## Products

| Method and path | Auth | Input | Success `data` |
|---|---|---|---|
| `GET /products` | none | pagination, `q` (search, see below), `category` (a category **slug**), `featured=true`, `onSale=true` (only products with an offer) | `{ items, pagination }`. Newest first, or by relevance when `q` is set |
| `GET /products/sitemap` | none | none (strict) | `{ products: [{ slug, updatedAt }], categories: [{ slug, updatedAt }] }`, added 2026-12-04. What may be indexed: active, not archived, in a visible category, never an `e2e-` slug, and outside production never a development-seed product. Categories only when they hold at least one such product (`updatedAt` is that product's newest change). Public fields only |
| `GET /products/:slug` | none | none | `{ product }`, with `description` and `category: { name, slug }` |
| `GET /admin/products` | admin | pagination, `q` (also an exact SKU, listed first), `category` (an **ObjectId**), `isActive=true\|false`, `stockStatus=low\|out` (low: 1–5 left; out: 0), `sort=newest\|oldest\|name-asc\|name-desc\|price-asc\|price-desc\|stock-asc\|stock-desc` (also applies to search results; without it, newest first, or by relevance when searching), `archived=true` (only archived products) | `{ items, pagination }`, including hidden products, with `sku` when set and `deletedAt`. **Archived products are left out unless `archived=true`** |
| `GET /admin/products/:id` | admin | none | `{ product }`, archived ones too (`deletedAt` set) |
| `GET /admin/products/:id/stock-history` | admin | pagination | `{ items: [{ _id, before, after, change, reason, by: { _id, username }, createdAt }], pagination }`, newest first. Admin stock changes only; a hidden product keeps its history; an unknown product is a 404 |
| `POST /products` | admin | see the fields below | 201 `{ product }` |
| `PATCH /products/:id` | admin | any of the fields below; `stock` must come with `expectedStock` | `{ product }`. 409 `STOCK_CHANGED` with `details.currentStock` when the stock is no longer `expectedStock`; nothing of the edit is saved. 409 `PRODUCT_ARCHIVED` for an archived product |
| `DELETE /products/:id` | admin | none | `null`. Hides the product (`isActive: false`); unchanged, and not the archive |
| `POST /admin/products/:id/archive` | admin | none | `{ product }` with `deletedAt` set and `isActive: false`. 409 `PRODUCT_IN_OPEN_ORDERS` (`details.openOrders`) while an open order contains it; 409 `PRODUCT_ARCHIVED` if it already is |
| `POST /admin/products/:id/restore` | admin | none | `{ product }` with `deletedAt: null`, still `isActive: false`. 409 `PRODUCT_NOT_ARCHIVED` if it isn't archived |
| `DELETE /admin/products/:id` | admin | `{ confirmName }`: the product's exact English name (strict body) | `null`. Permanent deletion, added 2026-12-04. An active or archived product (changed 2026-12-04: archiving first is no longer required) that **no order of any status and no stock-history record** refers to (409 `PRODUCT_HAS_HISTORY`, `details: { orders, stockAdjustments }`: archive it instead). A name that doesn't match exactly is a 400 on `confirmName`. Its images are queued for removal; the cleanup deletes a file only when no product and no category uses it |

- **Search (`q`, 1–100 characters)**, on `GET /products` and `GET /admin/products`:
  - A product matches when the text index finds a whole word (in either name or the description, including word forms such as "apples" for "apple"), **or** when every typed word starts a word in the English or Nepali name. A word starts the name or follows a space, hyphen, slash or bracket. Matching ignores case; regex characters are matched literally.
  - So "re" finds "Red Bull" while it is being typed, and "red bu" finds it too. The description is matched by whole words only. There is no typo correction.
  - Order: whole-word name matches first, then name-prefix matches, then description-only matches; equal scores newest first.
  - Up to 1,000 whole-word matches and 1,000 prefix matches are ranked per search. The prefix match can't use an index, so it reads every product the other filters allow.
- **`onSale=true`:** products whose `offerPrice` is set and below `price`. The backend only accepts an `offerPrice` below `priorLowestPrice`, the lowest price of the last 30 days, so every product listed is a real reduction. Newest first, like the plain list. It combines with `q`, `category` and `featured`.
- **Public product fields:** `_id, nameEn, nameNp, slug, price, offerPrice, priorLowestPrice, unit, stock, category, shopRating, isFeatured, images[{url}]`.
- **Fields an admin can write:** `nameEn` (1–150), `nameNp` (1–150), `price` (cents > 0), `offerPrice` (cents or `null`), `unit` (1–50), `stock` (≥ 0), `category` (ObjectId), `description` (≤ 5000), `images` (≤ 10 × `{ url, publicId }`), `shopRating` (1–5 or `null`), `costPrice` (purchase cost per unit in cents > 0, or `null` for unknown; admin-only, added 2026-12-04), `isFeatured`, `isActive`, `sku` (optional: 1–64 letters, digits, `.`, `_` or `-`, starting with a letter or digit; stored trimmed and upper-case; unique ignoring case; `null` on edit removes it).
- **Rules:**
  - **Stock edits name the stock the form loaded (`expectedStock`, PATCH only, required with `stock`).** The change is one conditional write in a transaction, so an order placed meanwhile is never overwritten: the admin gets the current stock and saves again.
  - **Every stock change is recorded (added 2026-11-29).** An optional `stockReason` (1–200 characters, only with `stock`) is stored with the stock before and after, the change, the admin and the time, in the same transaction: a refused or failed edit records nothing, and saving the same stock isn't an adjustment. Order placement, edits and cancellations change stock without an entry here; the orders record those.
  - A taken SKU or English name is a 409 with `details.sku` or `details.nameEn`. The SKU is admin-only: public responses never include it.
  - The slug is set from `nameEn` when the product is created, and never changes.
  - `offerPrice` must be below the lowest price of the last 30 days (`priorLowestPrice`, EU Omnibus rule).
  - `shopRating` is set by the admin; there are no customer reviews.
- **Archive (soft delete, added 2026-12-01).** Archiving removes clutter without deleting anything:
  - The product keeps its record. `deletedAt` and `deletedBy` (the admin) are set, and `isActive` becomes `false`, so it leaves the shop, can't be ordered (`ITEMS_UNAVAILABLE`), and drops out of the normal admin list.
  - **Refused while any open order** (`pending`, `confirmed`, `packed`, `out_for_delivery`) contains it. Delivered and cancelled orders don't block it: every order line keeps its own name, unit, price and SKU.
  - The check and the archive run in one transaction that writes the product first. A checkout of the same product at the same moment conflicts with it and is retried: either the checkout sees an inactive product, or the archive sees the new order and is refused, never both.
  - An archived product can't be edited (409 `PRODUCT_ARCHIVED`); restore it first. Restoring brings it back to the admin list still hidden, so showing it in the shop stays a separate decision.
  - Images are kept, so a restored product still has them.
- **Purchase cost (added 2026-12-04).** `costPrice` is optional and admin-only: admin responses include it (`null` when unknown), public product responses never do. Checkout copies it onto each new order line as `costSnapshot`, which only admin order responses and the analytics read. Changing the cost later never rewrites an order. No cost is ever invented for older products or orders.
- **Images:** `publicId` must be `products/` plus one name of 1 to 240 letters, digits, `_` or `-`, with no dots, extra slashes or `..`. `url` must be exactly `https://res.cloudinary.com/<cloud>/image/upload/[v<digits>/]<publicId>.<jpg|jpeg|png|webp>`, with no query, fragment, port or credentials. Each new image is checked with Cloudinary when the product is saved: at most `UPLOAD_MAX_BYTES` (default 5 MB), at most 6,000 × 6,000 pixels (from Cloudinary's record of the stored file; added 2026-11-28), stored as JPG, PNG or WebP. A rejected image is a 400 with `details.images` naming the reason. Images already on a product aren't checked again, so existing products are unaffected.
  - A rejected image returns a 400 with `details.images`, and the file is queued for deletion (the cleanup deletes it after the 15-minute grace period).
  - If Cloudinary can't be reached, the save returns a 503 `IMAGE_CHECK_UNAVAILABLE`.
  - Images an edit removes are **queued** for deletion, never deleted straight away. The cleanup job deletes each one after a 15-minute grace period, unless a product uses it by then, with the same claim and retry rules as abandoned uploads.

## Image uploads (admin)

`POST /admin/uploads/signature`, admin only. No body (or `{ "purpose": "product" }`) signs a product image in `products/`; `{ "purpose": "category" }` signs a category image in `categories/` (any other body is a 400). It returns:

```json
{ "uploadUrl": "https://api.cloudinary.com/v1_1/<cloud>/image/upload", "apiKey": "...", "timestamp": 1794590000,
  "publicId": "products/<uuid>", "overwrite": false, "allowedFormats": "jpg,jpeg,png,webp",
  "allowedMimeTypes": ["image/jpeg", "image/png", "image/webp"], "maxFileBytes": 5242880, "signature": "<sha1>" }
```

**How to upload one file:**
1. Request a signature.
2. In the browser, check `file.size` against `maxFileBytes` and `file.type` against `allowedMimeTypes`.
3. POST `FormData { file, api_key, timestamp, public_id, overwrite: "false", allowed_formats, signature }` to `uploadUrl`. `overwrite=false` is signed, so a signature can never replace an image that was already checked.
4. Save `{ url: secure_url, publicId: public_id }` in the product's `images`.

**Notes:**
- **One signature covers exactly one file,** at the server-chosen `publicId`, and Cloudinary rejects it after about an hour.
- **Tickets:** each signature records an upload ticket. Saving a product with that image only claims the ticket, and the cleanup job settles it later (see Data lifecycle).
- **Cleanup:** a file left unattached for over 24 hours is deleted by the cleanup job (see Data lifecycle).
- **Changed on 2026-11-13:** the response used to return `folder` and signed `folder`. It now returns `publicId` and signs `public_id`.

## Orders (customer, login required)

| Method and path | Input | Success `data` |
|---|---|---|
| `POST /orders` | body `{ items: [{ productId, qty (1–99), price }] (1–50 items), delivery: { name (1–100), phone, address (1–300), locality (1–100), note? (≤500) } }`. Strict: no prices or fees. Optional header `Idempotency-Key` (1–255 printable characters, no spaces) | 201 `{ order }` |
| `GET /orders/mine` | pagination | `{ items: [{ _id, orderNumber, total, status, paymentStatus, estimatedDeliveryDate, createdAt }], pagination }`, newest first |
| `GET /orders/:id` | own orders only (another user's order is a 404) | `{ order }`, with `items[{ productId, nameSnapshot, unitSnapshot, priceSnapshot, skuSnapshot?, qty }]` (`skuSnapshot` only when the product had a SKU at checkout; orders placed before 2026-12-01 have none; the internal `costSnapshot` is never included), `statusHistory[{ status, at }]` and `editableUntil` (ISO date while the customer can still change or cancel it, otherwise `null`) |
| `PATCH /orders/:id` | own `pending` order, within 60 minutes of placing it. Body `{ items?: [{ productId, qty (1–99) }] (1–50), delivery?: { phone?, address?, locality? } }`, at least one. `items` is the full new list of products **already in the order** (one left out is removed). Strict: no prices, totals, status, name or note | `{ order }` (as `GET /orders/:id`) |
| `POST /orders/:id/cancel` | own `pending` order, within 60 minutes of placing it; no body | `{ order }` with `status: "cancelled"` |

**Customer changes** (client decision, 2026-11-22; `src/modules/orders/order.service.ts`):
- **Who and when:** only the order's owner (another user's order is a 404), only while `pending`, and only within 60 minutes of `createdAt` on the server clock. Otherwise 409 `ORDER_NOT_EDITABLE`.
- **Prices:** each line keeps its checkout price (`priceSnapshot`). The server recomputes the subtotal, the delivery fee and the total, and the €20.00 minimum still applies (`MINIMUM_ORDER_NOT_MET`).
- **Removing everything** is a 400; cancel instead. Products can't be added.
- **Stock:** one transaction for the order and every stock change.
  - More of a product needs it still on sale and in stock (`ITEMS_UNAVAILABLE`, nothing changed).
  - Fewer, removed or cancelled returns exactly the difference.
  - A parallel change to the same order (another edit, a cancel, the admin confirming) conflicts and is re-checked, so stock is never returned twice.
- **Delivery corrections** change only that order's phone, address and locality, never the account.
- **Audit:** every change adds a `statusHistory` entry recorded as the customer, with a note, for the admin. The customer's timeline still shows each status once.

**Order emails** (added 2026-11-29; `src/modules/notifications/`): placing an order also queues two emails in the same transaction, one to the customer and one to the shop (`ORDER_NOTIFY_EMAIL`). They are sent afterwards by a background worker, so checkout never waits for email and an email failure never changes the order or its response. Retries back off from 1 minute to 6 hours, up to 8 attempts. No API change.

**Checkout rules** (`src/modules/orders/order.service.ts`):
- **Shown prices (R-09):** each line must carry `price`, the unit price in cents the customer was shown (`offerPrice ?? price` when the cart was filled). It is only compared, never charged: any difference, up or down, is a 409 `PRICES_CHANGED`, checked after availability (`ITEMS_UNAVAILABLE` comes first) and before the minimum. A missing or invalid `price` is a 400.
- **Phone:** stored without `+356`, and must be 7 to 15 digits.
- **Prices:** the offer price is charged when there is one, and each item keeps a copy of its name, unit and price, and its SKU when it has one (`skuSnapshot`, added 2026-12-01). A customer's own edit keeps these copies.
- **Minimum and delivery:** subtotal at least €20.00 (2000). Delivery is €5.00 (500) below €30.00 (3000), and free from €30.00.
- **Atomic:** stock is checked and taken, and the order saved, in one MongoDB transaction, or nothing happens. Problems return `ITEMS_UNAVAILABLE` with the stock that's left.
- **Payment:** cash on delivery. The order starts `pending`, with payment `pending`.
- **Order numbers:** look like `NG-YYYYMMDD-0001`, using Malta's date.
- **`Idempotency-Key`:**
  - repeats with the same key return the first order, even when sent at the same moment
  - keys are per user, and a different cart with the same key returns a 422
  - keys expire after 24 hours.

## Admin orders and stats

| Method and path | Input | Success `data` |
|---|---|---|
| `GET /admin/orders` | pagination, `status`, `from`/`to` (ISO date-time with an offset), `q` (an exact order number or phone), `archived=true` (only archived orders) | `{ items, pagination }` with delivery name, phone and locality, and `deletedAt`. **Archived orders are left out unless `archived=true`** |
| `GET /admin/orders/:id` | none | `{ order }` with `user: { username, email }`, the full `statusHistory` (`by`, `note`) and `deletedAt`; archived orders too |
| `PATCH /admin/orders/:id/status` | `{ status, note? }` | `{ order }` |
| `PATCH /admin/orders/:id/delivery-date` | `{ estimatedDeliveryDate: "YYYY-MM-DD" \| null }` | `{ order }` |
| `PATCH /admin/orders/:id/payment` | `{ paymentStatus: "paid" }` | `{ order }`. Only once the order is `delivered`, and only once |
| `POST /admin/orders/:id/archive` | none | `{ order }` with `deletedAt` set. Only a `cancelled` order whose payment isn't `paid`: otherwise 409 `ORDER_NOT_ARCHIVABLE`; 409 `ORDER_ARCHIVED` if it already is |
| `POST /admin/orders/:id/restore` | none | `{ order }` with `deletedAt: null`. 409 `ORDER_NOT_ARCHIVED` if it isn't archived |
| `GET /admin/stats` | none (any query param returns a 400) | `{ totalRevenue (cents; orders delivered or paid), ordersToday (Malta day, archived orders left out), pendingOrders }` |
| `GET /admin/analytics` | `from`, `to` (required, `YYYY-MM-DD` Malta days, both inclusive, `from` ≤ `to`, at most 731 days; any other parameter is a 400) | Sales & Analytics, added 2026-12-04. See **Admin analytics** below |

- **Status path:** `pending → confirmed → packed → out_for_delivery → delivered`. `cancelled` is allowed from `pending` or `confirmed`, and returns the stock once.
- **Logging:** every status, delivery date and payment change is recorded with who made it.
- **Archive (soft delete, added 2026-12-01):** moves cancelled test orders and mistakes out of the admin list without deleting anything.
  - Only `cancelled` and not `paid`. Delivered and paid orders are sales records and can't be archived; an open order must be cancelled first (which returns its stock).
  - One conditional update, so a status change at the same moment can't slip past the check. `deletedAt` and `deletedBy` (the admin) are stored; the status history is unchanged.
  - **Admin-side only:** the customer still sees the order in `GET /orders/mine` and `GET /orders/:id`. Archived orders are left out of the admin list and of `ordersToday`; revenue never counted cancelled orders.

## Admin analytics (added 2026-12-04)

`GET /admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD`, admin only (`requireAuth` + `requireRole("admin")`). Money in integer cents; `null` means unavailable, never zero.

- **Revenue is earned on delivery.** A delivered order counts on the Malta calendar day of its `delivered` status entry. Pending, confirmed, packed and out-for-delivery orders are reported apart as `pending` (orders placed in the range); `cancelled` orders (placed in the range) are reported and never counted; a `refunded` payment is never revenue.
- **`summary`:** `revenue` (delivered orders' totals: product lines at the price each order charged, offers included, plus delivery fees), `productRevenue`, `deliveryFees`, `deliveredOrders`, `unitsSold`, `averageOrderValue` (revenue ÷ delivered orders, rounded; `null` without orders), `costedRevenue` (product revenue on lines with a `costSnapshot`), `costOfGoods` and `grossProfit` (`costedRevenue − costOfGoods`; both `null` when no line in the range has a cost). Delivery fees are not in gross profit, and no operating costs are recorded, so there is no net profit.
- **`previous`:** the same totals for `previousRange`, the same number of days immediately before `from`.
- **`daily`:** one entry per day of the range, `{ date, revenue, deliveredOrders, previousRevenue }`, where `previousRevenue` is the matching day of the previous period by position. **`monthly`:** one entry per calendar month the range touches, `{ month, revenue, deliveredOrders, unitsSold }`.
- **`products`:** one row per product sold, `{ productId, name, unit, sku, units, revenue, costedUnits, costedRevenue, costOfGoods, grossProfit }`, ranked by units, then revenue, then name. Names and units are the latest order snapshots, so deleted or renamed products still read correctly. `costOfGoods` and `grossProfit` are `null` for a product with no costed line, and cover only `costedUnits` when some lines have no cost.
- One MongoDB aggregation; the delivered-order match uses the existing `{ status, createdAt }` index (an order is created before it is delivered).

## Admin customers (read-only, added 2026-11-29)

| Method and path | Input | Success `data` |
|---|---|---|
| `GET /admin/users` | pagination, `q` (1–100 characters: part of the name or email, case-insensitive, matched as plain text), `role=customer|admin` | `{ items: [{ _id, username, email, role, emailVerified, twoFactorEnabled, createdAt }], pagination }`, newest first |
| `GET /admin/users/:id` | none | `{ user, orders: { count, recent: [{ _id, orderNumber, total, status, createdAt }] } }`; `recent` is the latest 5. An unknown user is a 404 |

- Admin only, like every `/admin` route. Accounts can't be edited, disabled or deleted here (owner decision). Password hashes, token versions, reset tokens and 2FA codes never leave the server.
- `q` reads every user the role filter allows (no index): fine at a shop's customer count.

## Data lifecycle

| Data | Lifetime | How |
|---|---|---|
| Refresh sessions | 7 days | MongoDB TTL index on `expiresAt`. Expiry is also checked in code |
| Password reset links, 2FA codes | 30 minutes / 10 minutes | expiry fields checked in code at use |
| Idempotency keys | 24 hours | MongoDB TTL index on `createdAt` |
| Upload tickets (`reason: "upload"`) | about 24 hours after the signature, whether or not a product saved the image | the hourly cleanup job: it removes the ticket, and deletes the file only if no product uses it. **No TTL index**, so a ticket is never lost before its file is deleted |
| Removal tickets (`reason: "removed"`) | at least 15 minutes after an edit removes the image (longer if a retry back-off is already set) | the hourly cleanup job. If a product uses the image by then, only the ticket is removed |
| Orders, order counters, products, categories, users | permanent | no TTL and no cleanup. A test checks that only refresh sessions and idempotency keys have TTL indexes. Archiving an order or a product (added 2026-12-01) only sets `deletedAt`: nothing is ever removed |
| Guest cart (browser) | proposed 30 days | frontend only; not implemented yet (see `FRONTEND_PROGRESS.md`) |

**Upload cleanup** (`src/modules/uploads/upload-cleanup.ts`):
- **When:** runs in the API process one minute after start, then hourly, and only when Cloudinary is configured. `npm run cleanup:uploads` runs it once.
- **Overlap:** a MongoDB lease lock (`joblocks`, 10 minutes) stops overlapping runs, even across instances. A crashed run's lock expires.
- **What it deletes:** only ticketed files, 200 per run. An image a product uses is never deleted; its ticket is just removed.
- **Failures:** a failed delete keeps its ticket, is retried after its back-off (see **Retries**), and is reported as `partial` (the CLI exits with code 1).
- **Result:** `{ status, checked, deleted, inUse, failed }`, logged.
- **Claims:**
  - A product save first claims its images' tickets for 15 minutes, and the cleanup never touches a claimed ticket.
  - The cleanup claims one due ticket at a time, atomically, for 10 minutes. A save that meets a ticket being deleted gets 409 `UPLOAD_EXPIRED`.
  - Right before deleting, the worker re-takes its claim in one atomic write. It succeeds only if the claim never lapsed, no save holds a claim, and no edit has queued a removal since (the ticket's `rev`). Otherwise it skips the file.
  - After a failed or uncertain delete, the claim is kept until it expires (10 minutes), so saves of that file get 409 meanwhile.
  - Together these keep saved products from pointing at deleted files, within the timing limits listed in `PROGRESS.md` (Known Limits). A save is refused unless every ticket ends up with a live save claim and no live worker claim (R-14, fixed 2026-11-15).
- **Interrupted runs:** a worker that dies mid-delete leaves an expiring claim that the next run takes over. Cloudinary treats deleting a missing file as success.
- **Retries:** failed deletes are retried after 1, 2, 4, 8 and 16 hours, then daily (`attempts`, `nextAttemptAt` and `lastError` on the ticket). Failing tickets are skipped until due, so they never block newer ones.
- **Lock:** a 10-minute lease renewed after every file. A run that loses it stops with status `lock-lost`.
