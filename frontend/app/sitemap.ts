import type { MetadataRoute } from "next";

import { getSitemapEntries } from "@/lib/seo-data";
import { absoluteUrl } from "@/lib/site";

// /sitemap.xml: the public pages, then only the products and categories the API says may be indexed
// (GET /products/sitemap: active, not archived, in a visible category, real catalogue, and categories
// that hold at least one such product). Private pages (cart, checkout, wishlist, account, orders, login,
// register, admin) are never listed. Every URL is the page's canonical URL.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await getSitemapEntries();
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/products"), changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/categories"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/delivery"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/returns"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/image-credits"), changeFrequency: "yearly", priority: 0.2 },
  ];
  if (!entries) return staticPages;
  return [
    ...staticPages,
    ...entries.categories.map((c) => ({
      url: absoluteUrl(`/products?category=${encodeURIComponent(c.slug)}`),
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...entries.products.map((p) => ({
      url: absoluteUrl(`/products/${encodeURIComponent(p.slug)}`),
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
