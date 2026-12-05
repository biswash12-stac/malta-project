import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

// Private, account, admin and API paths: never crawled, by any bot.
const PRIVATE = ["/admin", "/api/", "/cart", "/checkout", "/wishlist", "/account", "/orders", "/order-confirmation", "/login", "/register", "/forgot-password", "/reset-password"];

// AI crawlers, named so the policy is explicit (owner decision 2026-12-05: allow both kinds). Answer and
// search bots fetch pages to answer questions with a link to the shop; training bots collect public
// pages for AI models. A bot with its own group ignores the "*" group, so each gets the same private paths.
const AI_CRAWLERS = [
  "OAI-SearchBot", "ChatGPT-User", "GPTBot",
  "Claude-SearchBot", "Claude-User", "ClaudeBot",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "CCBot",
];

// /robots.txt: public pages may be crawled; private, account, admin and API paths may not.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // No "allow: /": it adds nothing for Google (most specific rule wins), and parsers that apply the
      // first matching rule would read it as allowing everything below.
      { userAgent: "*", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, disallow: PRIVATE },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
