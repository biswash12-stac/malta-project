"use client";

// The current year for the footer. Reading the clock during prerendering makes Next.js (Cache Components)
// render the nearest Suspense boundary in the browser only, so this sits in its own tiny boundary
// (see Footer.tsx) instead of taking the whole page's server HTML with it.
export default function CurrentYear() {
  return <>{new Date().getFullYear()}</>;
}
