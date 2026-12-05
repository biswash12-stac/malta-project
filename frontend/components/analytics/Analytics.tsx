"use client";

// Google Analytics 4, only when NEXT_PUBLIC_GA_MEASUREMENT_ID is set AND the visitor has agreed.
// GA4 sets cookies, so EU/Maltese law (ePrivacy, GDPR) needs consent first: until the visitor clicks
// "Accept", no Google script loads. With no measurement ID, nothing renders at all.
import { useSyncExternalStore } from "react";
import Script from "next/script";

import { ANALYTICS_CONSENT_KEY, readConsent, setConsent, subscribeConsent } from "@/lib/analytics-consent";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
const VALID_ID = /^G-[A-Z0-9]{4,20}$/.test(GA_ID);

export default function Analytics() {
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => "unknown" as const);
  if (!VALID_ID) return null;
  if (consent === "granted") {
    return (
      <>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
        <Script id="ga4-init" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
        </Script>
      </>
    );
  }
  if (consent !== "none") return null; // declined, or not known yet (server render)
  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie consent"
      data-consent-key={ANALYTICS_CONSENT_KEY}
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-xl sm:inset-x-6"
    >
      <p>
        We&apos;d like to use Google Analytics cookies to understand how the shop is used. They are only set if you agree. See our{" "}
        <a href="/privacy" className="font-medium text-green-800 underline">
          Privacy Policy
        </a>
        .
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => setConsent("denied")} className="rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-800 hover:bg-gray-50">
          Decline
        </button>
        <button type="button" onClick={() => setConsent("granted")} className="rounded-lg bg-green-800 px-4 py-2 font-semibold text-white hover:bg-green-900">
          Accept
        </button>
      </div>
    </div>
  );
}
