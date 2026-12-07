
import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// Read API and site origins at build time.
const originOf = (value: string | undefined) => {
  try {
    return value ? new URL(value).origin : "";
  } catch {
    return "";
  }
};

const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL);

const siteIsHttps =
  (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://") &&
  apiOrigin.startsWith("https://");

// Explicit external image-host allowlist.
// Add a hostname only after verifying that product images actually use it.
const IMAGE_HOSTS = [
  "res.cloudinary.com",
  "cheers.com.np",
];

const imageSources = IMAGE_HOSTS.map((hostname) => `https://${hostname}`).join(" ");

const GOOGLE_ANALYTICS =
  "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com";

// Content Security Policy.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${imageSources} ${GOOGLE_ANALYTICS}`,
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

// Security headers.
const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

// Private pages must never be indexed.
const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const PRIVATE_PATHS = [
  "/admin/:path*",
  "/admin",
  "/cart",
  "/checkout",
  "/wishlist",
  "/account",
  "/orders/:path*",
  "/orders",
  "/order-confirmation",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

// Crawlers that should receive metadata in the initial HTML response.
const HTML_LIMITED_BOTS =
  /Googlebot|Google-InspectionTool|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  htmlLimitedBots: HTML_LIMITED_BOTS,

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...PRIVATE_PATHS.map((source) => ({
        source,
        headers: noIndex,
      })),
    ];
  },

  async redirects() {
    return [
      {
        source: "/privacy-policy",
        destination: "/privacy",
        permanent: true,
      },
      {
        source: "/terms-and-conditions",
        destination: "/terms",
        permanent: true,
      },
      {
        source: "/shop",
        destination: "/products",
        permanent: true,
      },

      // Enforce HTTPS behind the hosting proxy in production.
      ...(isProduction
        ? [
            {
              source: "/:path*",
              has: [
                {
                  type: "header" as const,
                  key: "x-forwarded-proto",
                  value: "http",
                },
                {
                  type: "host" as const,
                  value: "(?<host>.*)",
                },
              ],
              destination: "https://:host/:path*",
              permanent: true,
            },
          ]
        : []),
    ];
  },

  cacheComponents: true,

  images: {
    remotePatterns: IMAGE_HOSTS.map((hostname) => ({
      protocol: "https" as const,
      hostname,
    })),
  },

  partialPrefetching: true,

  // Avoid logging password-reset tokens from query strings.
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
