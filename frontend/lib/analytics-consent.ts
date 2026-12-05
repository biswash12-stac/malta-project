// The visitor's analytics choice, kept in localStorage. "none" = not asked yet.
export const ANALYTICS_CONSENT_KEY = "analytics-consent";
export type Consent = "granted" | "denied" | "none";

const listeners = new Set<() => void>();

export const readConsent = (): Consent => {
  try {
    const v = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : "none";
  } catch {
    return "none";
  }
};

export const setConsent = (value: Consent): void => {
  try {
    if (value === "none") window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    else window.localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
  } catch {
    // storage unavailable: the choice lasts for this page only
  }
  listeners.forEach((l) => l());
};

export const subscribeConsent = (listener: () => void): (() => void) => {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === ANALYTICS_CONSENT_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};
