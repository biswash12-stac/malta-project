# UX/UI Review: Malta Grocery Frontend

Date: 2026-11-13. Reviewer: the backend developer's assistant, read-only. No file in `frontend/` was changed.

## How this review was done

- **Code:** I read every route in `frontend/app/` and the shared components in `frontend/components/`, `context/`, `lib/` and `data/`.
- **Running site:** Chrome, driven by `puppeteer-core`, loaded 22 routes at **desktop 1440×900** and **phone 390×844**: 44 screenshots plus full-length pages. On each view it recorded console errors, failed requests, horizontal overflow, images without `alt`, controls without a name, form fields without a label, small tap targets, text under 12px, and text contrast (WCAG AA, measured from the computed colours).
- **Browser state:** the demo customer, demo admin and a filled cart were placed in the browser's `localStorage`, because that's where the current frontend reads them from.
- **Where it ran:** an identical, clean copy of `frontend/` on port 3001. `frontend/` itself returns 500 on port 3000 right now, because of a stale build cache (see R-1). The source code is the same.
- **Hallmark:** used for its audit checklist only. Its build and redesign steps don't apply to a read-only review.

Each finding is labelled:
- **[Seen]**: verified in a screenshot or a measurement in the browser.
- **[Code]**: found in the source.
- **[Manual]**: needs a person to check in a real browser or device.

## 1. Executive summary

The frontend has a strong start. The pages are broad: store, cart, checkout, account, orders and a full admin area. Product cards, the product page, checkout and the admin dashboard are clean and use one consistent visual language (dark header, green accent, rounded white cards). No page overflows sideways on a phone. Every image has alt text, every button and link has a name, and keyboard focus is visible.

The most important problems aren't styling. They're **trust and correctness**:
1. **Nothing is connected to the backend.** Products, prices, accounts, carts and orders are local demo data.
2. **The shop shows the wrong market.** Prices appear in **US dollars** on the home page and **Nepali rupees** everywhere else, for a store selling in **Malta, in euros**. The contact block says Kathmandu, Nepal, with a +977 phone number.
3. **Made-up social proof**: testimonials from "Lionel Messi" and "Cristiano Ronaldo", invented review counts, and invented category counts ("120+ Products"). This is risky under EU consumer law.
4. **There's no navigation menu on phones.** Shop, Categories, Offers and My Orders can't be reached from the header.
5. **Contrast is low across the site**: grey secondary text at 2.6:1 and white-on-green buttons at 2.2 to 3.2:1, below the 4.5:1 that WCAG AA requires.

Fix those five, and the site moves from "demo" to "credible shop".

## 2. Overall assessment

| Area | Rating | Notes |
|---|---|---|
| Visual design and layout | Good | Clean cards, good whitespace, consistent radius and shadows |
| Content and trust | Poor | Wrong currency and country, invented testimonials and counts, two brand names |
| Navigation (desktop) | Good | Clear top nav, breadcrumbs on the product page |
| Navigation (phone) | Poor | No menu button. The header is crowded |
| Shopping flow | Fair | Cart and checkout are clear; prices and fees don't match the business rules |
| Accessibility | Fair | Alt text and focus are good; contrast and form labels fail |
| Loading, empty and error states | Fair | Empty states exist; no loading, error or 404 pages |
| Backend integration | Not started | One unused login function, with the wrong path and response shape |

## 3. Issues by severity

### Critical

**C-1. Prices use the wrong currencies, and two different ones** [Seen] [Code]
- **Where:**
  - `components/product/ProductCard.tsx:70,75`, which renders `$` + `toFixed(2)`
  - `components/layout/FeaturedProducts.tsx`, which hard-codes `price: 3.99` etc.
  - "Rs." in 13 other files, including `app/(store)/products/[id]/page.tsx`, `cart`, `checkout`, `admin/page.tsx`, and `₹` in the admin revenue icon.
- **Evidence:** the home page shows "Fresh Green Apples **$3.99**", while the product page shows "Fresh Organic Apples **Rs. 250**". Those are two separate data sources describing the same product differently.
- **Why it matters:** the shop sells in Malta, and the API stores **euro cents**. Mixed currencies make customers distrust every price.
- **Fix:**
  - Add one formatter, `formatPrice(cents) => new Intl.NumberFormat("en-MT", { style: "currency", currency: "EUR" }).format(cents / 100)`, and use it everywhere.
  - Delete the hard-coded prices in `FeaturedProducts.tsx` and read featured products from `GET /api/v1/products?featured=true`.

**C-2. Made-up testimonials, reviews and counts** [Seen] [Code]
- **Where:**
  - `components/layout/ClientTestimonials.tsx:21-61`: "Biswash Mainali", "Jay Black", "Kiran Timsina", "Lionel Messi", "Cristiano Ronaldo"
  - review counts such as "(124 customer reviews)" on cards and the product page
  - "120+ Products" etc. in `ShopByCategory`.
- **Why it matters:** fake reviews and testimonials are a banned commercial practice under the EU Unfair Commercial Practices Directive, as amended by the Omnibus Directive. The backend has no reviews at all; `shopRating` is the shop's own rating.
- **Fix:**
  - Remove the testimonials section until there are real, attributed quotes.
  - Remove review counts.
  - If `shopRating` is shown, label it "Shop rating", with no count.
  - Show real category counts from the API, or none.

**C-3. Wrong country and contact details** [Seen]
- **Where:** footer (`components/layout/Footer.tsx`): "+977 9700000000", "support@malta.com", "Kathmandu, Nepal". The phone field placeholder at checkout is "98XXXXXXXX", which is Nepali format. Placeholders such as "Kathmandu, Lalitpur..." are used for the locality.
- **Fix:**
  - Use the client's real Maltese contact details, or leave them out until known.
  - Change the phone placeholder to "e.g. 7912 3456", which is a Maltese mobile.
  - Change the locality placeholder to Maltese towns, e.g. "Birkirkara, Sliema...".

**C-4. No navigation menu on phones** [Seen] [Code]
- **Where:** `components/layout/Navbar.tsx:273`. The links use `hidden md:flex`, and there's no menu button.
- **Evidence:** at 390px wide, the header shows only the logo, search, wishlist, cart and the account button. There's no way to reach Shop, Categories, Offers or My Orders except through the footer.
- **Fix:** add a menu button (`aria-label="Open menu"`, `aria-expanded`, `aria-controls`) that opens a full-height panel with the same links. Focus moves into the panel and returns to the button when it closes, and `Esc` closes it. The admin area already does this well, so reuse that pattern.

### High

**H-1. Text contrast fails WCAG AA** [Seen]

Measured with the computed colours:

| Text | Ratio | Needed | Example |
|---|---|---|---|
| Grey secondary text (≈ `gray-400`) | 2.6:1 | 4.5:1 | review counts, struck-through prices, "Product image", footer text |
| White on brand green `#35C477` | 2.2:1 | 4.5:1 | "Best Seller" badge, active "All" filter chip, cart count badge |
| Brand green `#35C477` as text on white | 2.2:1 | 4.5:1 | "Forgot Password?" and "Create Account" links |
| White on button green | 3.2:1 | 4.5:1 | "Shop Now", "Explore Now", "Buy Now", "Subscribe" |
| Green text `#279D5E` on white | 3.5:1 | 4.5:1 | "FRUITS", "Clear all", prices on the products page |
| Hero slide subtitle on peach | visibly almost invisible | 4.5:1 | "Get fresh fruits at the best prices" |

- **Fix:**
  - Use `gray-600` (`#4B5563`, about 7.5:1) for secondary text, never lighter on white.
  - Darken the brand green for text and button backgrounds to about `#047857` (`emerald-700`, about 5.5:1 with white), and keep `#35C477` for large decoration only.
  - Raise badge text to 12px or larger, bold.

**H-2. Form fields have no labels on login and admin forms** [Seen]
- **Where:** fields without a programmatic label:
  - `/login`: email and password
  - `/checkout`: all 7 fields
  - `/admin/products/add`: 8 fields
  - `/admin/orders`: search and 4 filters
  - `/admin/settings`: 7 fields
  - the footer newsletter field on every page.

  Checkout does show visible text, but it isn't connected to its field.
- **Fix:** give each `<label>` a `htmlFor` that matches the field's `id`, or wrap the field in the label. Use `aria-label` only for a field with no visible text, such as search. Never use a placeholder as the only label.

**H-3. Checkout rules don't match the business** [Seen] [Code]
- **Where:** `app/(store)/checkout/page.tsx:35`, `DELIVERY_CHARGE = 50`, shown as "Rs. 50".
- **The real rules, enforced by the API:** a €20.00 minimum order; €5.00 delivery below €30.00, and free from €30.00.
- **Fix:**
  - Show "Free delivery from €30" and "Minimum order €20" in the cart and at checkout.
  - Disable "Place order" below the minimum.
  - Show the totals the API returns after the order is placed.

**H-4. Intro animation hides the home page for about 4 seconds** [Seen] [Code]
- **Where:** `components/layout/BazaarInto.tsx`. A full-screen "BAZAAR." intro covers everything on the first visit of each browser session. It ignores `prefers-reduced-motion`, and its letter-spaced labels are low contrast.
- **Why it matters:** first-time visitors are the ones deciding whether to stay, and they see no products or actions for about 4 seconds. On slow phones it will feel longer.
- **Fix:** remove it, or cut it to under 1 second, let any click or key skip it, and skip it completely under `prefers-reduced-motion: reduce`.

**H-5. Two brand names** [Seen] [Code]
- **Evidence:** the store header says "Bazaar.", the newsletter, footer and admin say "Malta.", and the browser tab title is "Bazaar - Your Online Store". In the source, "Bazaar" appears 4 times and "Malta" 31 times.
- **Fix:** confirm the client's brand name, then use it everywhere, including `app/layout.tsx` metadata.

**H-6. Demo login and passwords in the browser** [Code] (see `FRONTEND_PROGRESS.md`)
- **Where:** `context/AuthContext.tsx`.
- **Problems:**
  - Demo accounts with plain-text passwords are written into the code.
  - New registrations are saved, password included, in `localStorage`.
  - The admin area is protected only by a role value in `localStorage`.
- **Fix:** replace it with the API login, as described in section 9.

### Medium

**M-1. No loading, error or 404 pages** [Code]
- **Where:** there's no `loading.tsx`, `error.tsx`, `not-found.tsx` or `global-error.tsx` anywhere in `app/`.
- **Seen:** `/no-such-page` shows Next.js's default 404, without the shop's header or footer.
- **Fix:**
  - Add `app/(store)/not-found.tsx` with the header, a short message and links to Shop and Home.
  - Add `app/(store)/error.tsx` with a retry button.
  - Add `loading.tsx` skeletons for `/products`, `/products/[slug]`, `/orders` and the admin lists, shaped like the real cards and rows. These matter once data comes from the API.

**M-2. Browser `alert()` and `confirm()` used for feedback** [Code]
- **Where:** 14 uses in admin pages, e.g. `app/admin/categories/add/page.tsx:39,52` ("Category created successfully!") and `components/admin/products/ProductForm.tsx` ("Please select a product image.").
- **Fix:**
  - Show field errors next to the field, with `aria-invalid` and `aria-describedby`.
  - Show success as a small toast with `role="status"`.
  - Use an in-page confirmation dialog for deletes.
  - Currently only 8 places use `role="alert"`, `aria-live` or `aria-invalid`.

**M-3. Several button styles** [Seen]
- **Evidence:** primary actions use three treatments: black ("Add to Cart", "Place Order"), green ("Shop Now", "Subscribe", "Add New Product") and light green with dark text ("Login"). The products page has up to 10 distinct button styles in view.
- **Fix:** define three variants and use only those:
  - `primary`: dark green background, white text
  - `secondary`: white with a border
  - `ghost`: text only.

  Make one primary action per screen.

**M-4. The phone header is crowded** [Seen]
- **Evidence:** at 390px, the "Bazaar." logo touches the search icon, and "My Account" wraps onto two lines.
- **Fix:** on phones, show the account icon only (with an `aria-label`), and add 16px or more of space after the logo.

**M-5. Hero slider** [Seen] [Manual]
- **Evidence:**
  - The active slide's subtitle is almost invisible on its peach background (H-1).
  - The active slide has no action button; "Buy Now" shows only on the next slide peeking in.
  - On phones the headline is cut off at the top ("Fresh" partly hidden).
  - The slide image looked blurred in the capture. That may be mid-transition, so check it by hand.
- **Fix:** give every slide a visible headline, a readable subtitle and one action. Consider one static hero with a single strong image and "Shop now": sliders are rarely seen past the first slide.

**M-6. Product names repeated and cut short** [Seen]
- **Evidence:** cards show "Fresh Green Apples (ताजा हरि…" and then the Nepali name again on the next line. On phones, names are cut down to two words ("Fresh…").
- **Fix:** show `nameEn` on one line, clamped to 2 lines, with `nameNp` below it. Don't repeat the Nepali name in brackets.

**M-7. Product page heading and layout** [Seen]
- **Evidence:**
  - The product page has **no `<h1>`**: the product name is styled text.
  - "Related Products" fills 2 of 4 grid columns and leaves a large gap.
  - The image caption just says "Product image".
  - The three trust items read "Delivery information", "Quality-focused shopping" and "Customer assistance", which are placeholder text.
- **Fix:**
  - Make the product name the page's `<h1>`.
  - Hide related products when there are fewer than 4, or centre them.
  - Remove the caption.
  - Replace the trust items with real facts: "Delivery across Malta", "Free from €30", "Pay cash on delivery".

**M-8. Images use plain `<img>`** [Code]
- **Evidence:** 14 `<img>` tags against 2 files using `next/image`, which matches the 24 ESLint warnings.
- **Why it matters:** larger downloads and slower first paint on phones.
- **Fix:** use `next/image` with `sizes`, and add `res.cloudinary.com` to `images.remotePatterns` in `next.config.ts`.

**M-9. Section labels in spaced capitals** [Seen]
- **Evidence:** "OUR SELECTION", "EXPLORE OUR COLLECTION", "FRUITS", "ALMOST THERE": small, widely spaced capitals above headings. They're hard to read, add noise, and several fail contrast.
- **Fix:** remove the small labels above section headings; the heading says enough. For category tags, use sentence case at 12px or more.

**M-10. Social icons drawn as letters** [Seen]
- **Evidence:** the footer shows "f X I Y" as letters.
- **Fix:** use real icons, each with an `aria-label` ("Facebook", "Instagram"...), and only for accounts that exist.

### Low

- **L-1. Two `<h1>`s on admin pages** [Seen]: the sidebar logo "Malta." is an `<h1>`, as well as the page title. Make the logo a `<p>` or a link.
- **L-2. `/account` has no `<main>` landmark** [Seen]. Wrap the page content in `<main>`.
- **L-3. Small tap targets** [Seen]: the slider dots, testimonial dots and footer links are smaller than 24×24px. Give them 44×44px touch areas on phones, using padding.
- **L-4. Admin preview banner** [Seen]: "Frontend preview mode" is honest and useful. Keep it until the API is connected, then remove it.
- **L-5. Admin statuses and order numbers** [Seen]:
  - The admin uses "Processing" and "Shipped", and order numbers like "MLT-1005".
  - The API uses `pending`, `confirmed`, `packed`, `out_for_delivery`, `delivered` and `cancelled`, and numbers like `NG-20261113-0001`.
  - Align them when connecting (see section 9).
- **L-6. Dev-only badge** [Seen]: the "N" button in the corner is Next.js's development indicator. It doesn't show in production.

## 4. Pages and components affected

| Page / component | Issues |
|---|---|
| `components/layout/Navbar.tsx` | C-4, M-4, H-5 |
| `components/layout/BazaarInto.tsx` | H-4 |
| `components/layout/HeroSlider.tsx` | M-5, H-1 |
| `components/layout/FeaturedProducts.tsx`, `components/product/ProductCard.tsx` | C-1, C-2, M-6, H-1 |
| `components/layout/ShopByCategory.tsx` | C-2 |
| `components/layout/ClientTestimonials.tsx` | C-2 |
| `components/layout/Footer.tsx` | C-3, M-10, H-1, H-2 (newsletter) |
| `app/(store)/products/[id]/page.tsx` | C-1, M-7 |
| `app/(store)/checkout/page.tsx` | H-2, H-3, C-3 |
| `app/(auth)/login/page.tsx` | H-2, H-6 |
| `context/AuthContext.tsx` | H-6 |
| `app/admin/*`, `components/admin/products/ProductForm.tsx` | H-2, M-2, L-1, L-5 |
| `app/` (route-level files) | M-1 |

## 5. Mobile findings (390×844)

- **[Seen]** No horizontal scroll on any of the 22 routes.
- **[Seen]** No store navigation menu (C-4). The header is crowded (M-4).
- **[Seen]** The hero headline is cut off at the top, and its text is squeezed into a narrow column (M-5).
- **[Seen]** Product names are cut to one or two words (M-6).
- **[Seen]** The admin area has a working menu (hamburger) and stacked stat cards, which is good.
- **[Seen]** Checkout stacks cleanly into one column.
- **[Manual]** Check on a real phone:
  - The number keyboard for phone fields (`inputMode="tel"`) and email fields (`type="email"`).
  - Sticky "Add to Cart" and "Place Order" buttons while scrolling.
  - Whether the iOS safe area covers the bottom of the page.

## 6. Accessibility findings

- **[Seen] Good:**
  - `lang="en"` is set, and every image has alt text.
  - Every button and link has a name, including icon buttons such as "Shopping cart with 0 items".
  - Keyboard focus shows a visible outline on the first 12 controls of the home page.
- **[Seen] To fix:** contrast (H-1), labels (H-2), the missing `<h1>` on the product page and two `<h1>`s in the admin (M-7, L-1), the missing `<main>` on `/account` (L-2), and small tap targets (L-3).
- **[Code]** Form errors are mostly not announced (M-2), and the intro ignores reduced motion (H-4).
- **[Manual]** Check:
  - Screen reader announcements for cart updates.
  - Focus being trapped in the search panel and dialogs.
  - Zoom to 200% without anything overlapping.

## 7. Performance-related UX

- **[Seen]** About 4 seconds of intro before any content (H-4).
- **[Code]** Plain `<img>` instead of `next/image` (M-8). Hero and product images come straight from `images.unsplash.com`.
- **[Code]** Every catalogue page reads static demo data today. Once it reads from the API, add `loading.tsx` skeletons (M-1) so the layout doesn't jump.

## 8. Environment finding

**R-1. `frontend/` returns HTTP 500 on every page in development** [Seen]
- **Error:** `Cannot find module '…/node_modules/@tailwindcss/turbopack/dist/index.js'`.
- **The file exists:** Node loads it, and the production build passes.
- **Cause:** Turbopack's on-disk cache `frontend/.next/dev/cache`, last written at 20:22, still points at an earlier, half-removed install. The dependencies were reinstalled at 21:04.
- **Proof:** an identical copy of the source with a fresh cache serves every page with status 200.
- **Fix:** stop `npm run dev`, delete `frontend/.next/dev/cache`, and start it again. The folder is generated and ignored by Git.

## 9. Backend integration findings

Full details and the tested security settings are in `FRONTEND_PROGRESS.md`. The API shapes are in `backend/PROGRESS.md` under "API So Far".

**Confirmed problems in existing code:**
- **`services/auth.services.ts`:**
  - It calls `${NEXT_PUBLIC_API_URL}/api/auth/login`, but the route is `/api/v1/auth/login`, and `NEXT_PUBLIC_API_URL` isn't set (there's no `frontend/.env.local`).
  - It reads `data.message` and `result.user`, but the API returns `{ success, data: { user } }` and errors as `{ success: false, error: { code, message, details } }`.
  - The login page doesn't use this function at all; it uses the demo `AuthContext`.
- **Types don't match the API:**
  - User: `_id`, `name` and role `"user"`, against `id`, `username` and role `"customer"`.
  - Product: `name`, `image`, `originalPrice`, `rating` and `reviews`, against `nameEn`, `nameNp`, `slug`, `price`, `offerPrice`, `images[]` and `shopRating`.
  - Order: uppercase statuses and `PAID`/`UNPAID`, against the lowercase API values.
  - `productId`: a number, against a string ID.
- **Product URLs** use `/products/[id]`. The API looks products up by `slug`.

**Not built yet:**
- every data read and write through the API
- refreshing the session on a 401 (`POST /auth/refresh`)
- the 2FA step at login
- the `Idempotency-Key` header at checkout
- image uploads through the signed Cloudinary flow, with the size and type check before uploading
- pagination from the API.

**Backend side (ready):**
- CORS allows `http://localhost:3000` with credentials, and the headers `Content-Type`, `Authorization` and `Idempotency-Key`.
- The live check on 2026-11-13: the backend is healthy, and its readiness check reports the database as ready.
- The development database has no products yet. The placeholder seed is still to come, so expect empty lists after connecting.

## 10. Implementation roadmap

| Step | Work | Issues |
|---|---|---|
| 1 | Clear the dev cache so the site runs | R-1 |
| 2 | Trust fixes: one currency (EUR, from cents), remove invented testimonials, reviews and counts, real contact details, one brand name | C-1, C-2, C-3, H-5 |
| 3 | Phone menu and phone header | C-4, M-4 |
| 4 | Contrast tokens (`gray-600` text, darker green) and the three button variants | H-1, M-3, M-9 |
| 5 | Form labels and inline errors; replace `alert()` and `confirm()` | H-2, M-2 |
| 6 | Connect to the API: auth, catalogue, cart to checkout with `Idempotency-Key`, My Orders, then admin | H-3, H-6, section 9 |
| 7 | Loading, error and 404 pages; `next/image` | M-1, M-8 |
| 8 | Polish: hero, product page, intro, headings and landmarks, tap targets | H-4, M-5, M-6, M-7, L-1 to L-5 |
| 9 | Apply and browser-test the CSP from `FRONTEND_PROGRESS.md` | security |
