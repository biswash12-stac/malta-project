# Launch compliance: design (short)

**Date:** 2026-12-01. **Approved by the user** in conversation ("okey do the needfull") after the triage below.

## Why

The site goes live soon to real customers in Malta. It needs the legally required information and honest content, and nothing beyond that. The user asked to skip anything not important for this project.

## In scope

1. **Business details in one place.** `frontend/lib/business.ts` holds company name, address, email, phone, registration number and VAT number. All values start empty: nothing is invented. The footer and the policy pages read from it. An empty value shows "to be added" on the policy pages, and the footer leaves that line out. The owner fills it in before launch.
2. **Pages:**
   - `/privacy`: what is collected, why, processors, retention, rights, cookies;
   - `/terms`: ordering, prices, cash on delivery, the €20 minimum, delivery fees, cancellation;
   - `/returns`: the EU 14-day right and its exceptions for perishables and sealed goods, damaged or wrong items;
   - `/image-credits`: the 3 Open Food Facts images (CC BY-SA 3.0).

   The texts follow how the shop actually works (`backend/API.md`), and each page says it should be checked by the owner.
3. **Honesty fixes:**
   - remove the made-up testimonials section from the homepage;
   - remove the "Up to 30% offer" hero slide;
   - remove the newsletter form, which saves nothing;
   - replace the placeholder footer contacts with the business details.
4. **Footer links:** link only to pages that exist. Add Privacy, Terms, Returns and Image credits; drop FAQ, About, Track Order, Settings and Contact (contact details are shown directly).
5. **Form notices:** at checkout, "By placing your order you agree to the Terms and Returns policy; see the Privacy policy". At registration, the same for Terms and Privacy. Text and links only, no extra checkbox.

## Out of scope (agreed)

- a cookie banner (only strictly necessary login cookies exist);
- analytics and third-party embeds (none exist);
- alt-text, accessibility and SEO work beyond the above.

No backend or API change.

## Approaches

- **Chosen:** static Next.js pages with the text in code, plus a single business-details file. Simple, versioned, and enough for a handful of pages.
- **Rejected:** an admin-editable CMS for policy pages. Much more work, plus new backend endpoints, for text that rarely changes.

## Left to the builder

The page layout follows the existing store pages. Wording stays plain English. Each page gets a `metadata` title and description.
