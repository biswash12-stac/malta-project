"use client";

// Lets visitors change their analytics choice (the consent banner shows again). Only when analytics is configured.
import { setConsent } from "@/lib/analytics-consent";

const ENABLED = /^G-[A-Z0-9]{4,20}$/.test(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "");

export default function CookieSettingsButton({ className }: { className?: string }) {
  if (!ENABLED) return null;
  return (
    <button type="button" onClick={() => setConsent("none")} className={className}>
      Cookie settings
    </button>
  );
}
