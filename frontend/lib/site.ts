// The public site address and name, used for canonical URLs, the sitemap, robots.txt, Open Graph and
// JSON-LD. Set NEXT_PUBLIC_SITE_URL to the production address (https://...) at deployment; until then
// it falls back to the local development address.
import { BUSINESS } from "./business.ts";

const FALLBACK_URL = "http://localhost:3000";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

// In production the address must be set and public: a silent localhost fallback would put
// http://localhost into every canonical URL, the sitemap and robots.txt. So `next build` and
// `next start` fail with a clear message instead. Development and tests keep the local fallback.
export const siteUrlFrom = (value: string | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): string => {
  let url: URL | null = null;
  try {
    url = new URL(value ?? "");
  } catch {
    url = null;
  }
  const usable = url !== null && (url.protocol === "https:" || url.protocol === "http:");
  if (nodeEnv === "production") {
    if (!usable || LOCAL_HOSTS.has(url!.hostname)) {
      throw new Error(
        `NEXT_PUBLIC_SITE_URL must be the shop's public address in production (for example https://www.yourshop.mt). Got: ${JSON.stringify(value ?? "")}`
      );
    }
    return url!.origin;
  }
  return usable ? url!.origin : FALLBACK_URL;
};

export const SITE_URL = siteUrlFrom(process.env.NEXT_PUBLIC_SITE_URL);

// The brand name shown in titles until the business name is filled in (lib/business.ts).
// The shop's brand (owner decision, 2026-12-04): every page, title, image and email display reads it here.
export const SITE_NAME = BUSINESS.name.trim() || "HamalBazar";

export const SITE_DESCRIPTION =
  "Nepali and South Asian groceries, spices, snacks and household essentials, delivered across Malta. Pay cash on delivery.";

export const absoluteUrl = (path: string, base: string = SITE_URL): string =>
  `${base}${path.startsWith("/") ? path : `/${path}`}`;
