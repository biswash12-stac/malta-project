# Launch Compliance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Legal pages, real business details and honest content for the Malta launch.

**Architecture:** One business-details module (`lib/business.ts`) feeds the footer and four static policy pages. Honesty fixes remove the made-up content. Frontend only.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind, Node test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-01-launch-compliance-design.md`

## Global Constraints

- No backend, API or database change.
- Never invent business details. Empty values show "to be added" on policy pages; the footer leaves the line out.
- Policy facts come from `backend/API.md`:
  - cash on delivery;
  - a €20 minimum order;
  - delivery fee €5 below €30, free from €30;
  - customers can cancel a `pending` order within 60 minutes of placing it;
  - login sessions last 7 days;
  - orders and accounts are kept with no automatic deletion.
- No commits. The user approves commits separately (CLAUDE.md).
- Restore `frontend/AGENTS.md` if `next dev` rewrites it.

## Review Focus

- **Business details all empty:** the footer shows no contact block, and the policy pages render "to be added" without crashing.
- **A partly filled business record** (for example, email only): the footer shows only the filled lines.
- **Footer links:** none points to a missing page. Every link must resolve to an existing route.
- **Mobile:** policy pages and the checkout notice don't overflow at 390 px.
- **Checkout submit:** the notice doesn't block or change the submit button.

---

### Task 1: Business details module

**Files:**
- Create: `lib/business.ts`
- Test: `tests/business.test.ts`

**Interfaces:**
- Produces:
  - `BUSINESS: { name, address, email, phone, registrationNumber, vatNumber }`, all strings, all `""`;
  - `contactLines(b = BUSINESS): { label: string; value: string }[]`, which skips empty fields;
  - `orToBeAdded(v: string): string`, which returns `v`, or `"to be added"` when `v` is empty.

- [ ] Test: `contactLines` of an all-empty record returns `[]`. With only `email` set, it returns one line with label `"Email"`. `orToBeAdded("")` returns `"to be added"`, and `orToBeAdded("X")` returns `"X"`.
- [ ] Run `node --test tests/business.test.ts`: it fails because the module is missing.
- [ ] Implement the module.
- [ ] Run the test again: it passes.

### Task 2: Policy pages

**Files:**
- Create:
  - `app/(store)/privacy/page.tsx`
  - `app/(store)/terms/page.tsx`
  - `app/(store)/returns/page.tsx`
  - `app/(store)/image-credits/page.tsx`
  - `components/legal/LegalPage.tsx`

**Interfaces:** consumes `BUSINESS` and `orToBeAdded`. `LegalPage({ title, updated, children })` renders the layout used by all four pages.

- [ ] Write each page with a `metadata` title and description.
  - **Privacy:**
    - who is responsible (the business details);
    - data collected (account: username, email, password hash; orders: name, phone, delivery address, items);
    - the purpose (accounts, delivering orders, order emails);
    - processors (MongoDB Atlas for the database, Cloudinary for product images, the email provider);
    - retention (sessions 7 days; orders and accounts kept until the customer asks to delete them, apart from records the law requires to be kept);
    - rights (access, correction, deletion, complaint to Malta's data protection authority, the IDPC);
    - cookies (only strictly necessary login cookies; no analytics or advertising cookies).
  - **Terms:**
    - ordering and prices (prices in euro, shown at checkout and confirmed by the server);
    - cash on delivery;
    - the €20 minimum;
    - delivery fee €5 below €30, free from €30;
    - delivery within Malta;
    - cancellation of a pending order within 60 minutes, after that by contacting the shop;
    - a link to Returns.
  - **Returns:**
    - the 14-day withdrawal right for eligible goods;
    - the exceptions: perishable goods and goods sealed for health or hygiene reasons once opened;
    - damaged or wrong items reported on delivery or soon after;
    - refund in the original payment form (cash);
    - contact.
  - **Image credits:** a table of the 3 uploaded images with their source links and the attributions from `seed data/image-collection/images.md`, plus "CC BY-SA 3.0" linked to `https://creativecommons.org/licenses/by-sa/3.0/`. It also says the other photos are the shop's own and that trademarks belong to their owners.
  - **Every page:** a line saying the text should be checked by the owner before launch, and a "Last updated 2026-12-01" date.
- [ ] Run `npx tsc --noEmit --incremental false` and `npm run lint`: 0 errors.

### Task 3: Honesty fixes and footer

**Files:**
- Modify:
  - `app/(store)/page.tsx`: remove `ClientTestimonials`;
  - `components/layout/HeroSlider.tsx`: remove the "Up to 30% offer" slide;
  - `components/layout/Footer.tsx`: remove the newsletter section, replace the placeholder contacts with `contactLines()`, and set the link groups below.

**Interfaces:** consumes `contactLines`.

- [ ] Footer link groups, all to existing routes:
  - **My Account:** My Account, Order History, Shopping Cart, Wishlist.
  - **Help & Legal:** Terms & Conditions `/terms`, Privacy Policy `/privacy`, Returns & Refunds `/returns`, Image Credits `/image-credits`.
  - **Shop:** Shop `/products`, Categories `/categories`.
- [ ] Footer brand line and copyright use `BUSINESS.name` when it is set, and otherwise keep the current text.
- [ ] Check that every footer `href` matches a route under `app/` (use `find app -name page.tsx`).

### Task 4: Form notices

**Files:**
- Modify: `app/(store)/checkout/page.tsx` (near the Place Order button, line about 484) and `app/(auth)/register/page.tsx` (near the submit button, line about 320).

- [ ] **Checkout:** "By placing your order you agree to our Terms & Conditions and Returns policy. See our Privacy Policy for how we use your details." Each policy name links to its page.
- [ ] **Register:** "By creating an account you agree to our Terms & Conditions and Privacy Policy." Each policy name links to its page.

### Task 5: Verify

- [ ] From `frontend/`, run `npm test`, `npm run lint` and `npx tsc --noEmit --incremental false`: all pass and lint shows 0 errors.
- [ ] Browser check on `http://localhost:3000` (desktop 1366 px, mobile 390 px):
  - the homepage has no testimonials, no 30% slide and no newsletter;
  - the footer links all open;
  - all four policy pages render;
  - the checkout and register notices show, with no overflow and no console errors.
