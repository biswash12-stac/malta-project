import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// The origins the browser talks to. Read at build time, like every NEXT_PUBLIC_ value.
const originOf = (value: string | undefined) => {
  try {
    return value ? new URL(value).origin : "";
  } catch {
    return "";
  }
};
const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL);
// upgrade-insecure-requests only when the site AND the API are HTTPS: a local production build talking to
// http://localhost:4000 would otherwise have its API calls rewritten to https and fail.
const siteIsHttps =
  (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://") && apiOrigin.startsWith("https://");

// Content-Security-Policy, enforced. Without nonces on purpose: per-request nonces (proxy.ts) force every
// page into dynamic rendering (Next.js CSP guide), which would undo the shop's static and cached pages.
// So script-src keeps 'unsafe-inline' for Next's own inline scripts; everything else is narrowed:
// - scripts only from this site and Google Tag Manager (loaded only after cookie consent);
// - network calls only to this site, the API, Cloudinary's upload endpoint (admin image uploads go
//   straight from the browser, signed by the API) and Google Analytics;
// - images from this site, Cloudinary and Google Analytics; no plugins, frames, foreign forms or <base>.
// 'unsafe-eval' and the dev server's WebSocket are development-only.
// Trusted Types (require-trusted-types-for 'script') is not set: React writes the JSON-LD blocks and
// next/script writes the analytics bootstrap through innerHTML, which it would block.
const GOOGLE_ANALYTICS = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://res.cloudinary.com ${GOOGLE_ANALYTICS}`,
  "font-src 'self'",
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""} https://api.cloudinary.com ${GOOGLE_ANALYTICS}${isProduction ? "" : " ws: wss:"}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProduction && siteIsHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

// Security headers on every response. HSTS is sent in production only: browsers ignore it over plain
// http anyway, and on localhost it would only get in the way. One year, subdomains included, no preload:
// preload is hard to undo and needs the final domain set up first.
// COOP same-origin isolates the window: the shop opens no popups (no OAuth or payment windows). If
// Google sign-in is ever turned on, switch to same-origin-allow-popups.
const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

// Private pages: never indexed, even if a crawler ignores robots.txt.
const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
const PRIVATE_PATHS = ["/admin/:path*", "/admin", "/cart", "/checkout", "/wishlist", "/account", "/orders/:path*", "/orders", "/order-confirmation", "/login", "/register", "/forgot-password", "/reset-password"];

// Crawlers that get page metadata (title, description, canonical, Open Graph) in the <head> of the first
// HTML response instead of streamed later in the body. This is Next.js's default list (next/dist/shared/lib/
// router/utils/html-bots.js), plus Googlebot and Google's URL inspection tool: Next.js leaves those out
// because they run JavaScript, but streamed metadata ends up in <body>, where search engines may ignore it.
// Ordinary visitors still get streamed metadata (faster first paint).
const HTML_LIMITED_BOTS =
  /Googlebot|Google-InspectionTool|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }, ...PRIVATE_PATHS.map((source) => ({ source, headers: noIndex }))];
  },
  async redirects() {
    return [
      // Common addresses for the legal pages and the shop.
      { source: "/privacy-policy", destination: "/privacy", permanent: true },
      { source: "/terms-and-conditions", destination: "/terms", permanent: true },
      { source: "/shop", destination: "/products", permanent: true },
      // Behind a hosting proxy that terminates TLS, plain-http requests carry x-forwarded-proto: http.
      // Send them to https. Local requests have no such header, so http://localhost keeps working.
      ...(isProduction
        ? [{ source: "/:path*", has: [{ type: "header" as const, key: "x-forwarded-proto", value: "http" }, { type: "host" as const, value: "(?<host>.*)" }], destination: "https://:host/:path*", permanent: true }]
        : []),
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // Product images live on Cloudinary (next/image, components/ui/ProductImage.tsx). Cloudinary resizes
  // them itself through a custom loader; this pattern allows its delivery host for any image that
  // goes through the Next.js optimizer instead.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com", pathname: "/**" }],
  },
  partialPrefetching: true,
  // The dev server logs every request with its query string. Password-reset links carry their
  // token there (/reset-password?token=...), so those requests are left out of the log.
  logging: {
    incomingRequests: {
      ignore: [/^\/reset-password(?:[/?#]|$)/],
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
