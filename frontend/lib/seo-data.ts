// Server-only public catalogue reads for SEO (metadata, JSON-LD, sitemap). Plain GETs to the public API
// with no cookies, cached with "use cache" (cacheComponents is on). A failure returns null or an empty
// list, so metadata and the sitemap degrade instead of breaking a page or the build.
import "server-only";

import { cacheLife } from "next/cache";

import { CATALOG_PAGE_SIZE, HOME_FEATURED_COUNT, HOME_OFFER_COUNT } from "@/lib/catalog-page";
import type { Pagination } from "@/types/api";
import type { Category } from "@/types/category";
import type { Product, ProductDetail } from "@/types/product";

const API = `${(process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "")}/api/v1`;

const getJson = async <T>(path: string): Promise<T | null> => {
  try {
    const res = await fetch(`${API}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { success?: boolean; data?: T };
    return body.success ? (body.data ?? null) : null;
  } catch {
    return null;
  }
};

export type SeoProduct = {
  nameEn: string;
  slug: string;
  description?: string;
  price: number;
  offerPrice: number | null;
  unit: string;
  stock: number;
  images: { url: string }[];
  category: { name: string; slug: string };
};
export type SeoCategory = { name: string; slug: string };

// The status as well as the body: a product page must tell "no such product" (a real 404) apart from
// "the API is down" (keep the page, let the browser retry).
const getJsonWithStatus = async <T>(path: string): Promise<{ status: number; data: T | null }> => {
  try {
    const res = await fetch(`${API}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { status: res.status, data: null };
    const body = (await res.json()) as { success?: boolean; data?: T };
    return { status: res.status, data: body.success ? (body.data ?? null) : null };
  } catch {
    return { status: 0, data: null };
  }
};

// A product page's server data: the product and up to 4 others from its category (internal links).
// The public API returns public fields only (never costs or admin data). Errors are cached for seconds,
// not minutes, so a short API outage doesn't stick.
export type ProductPageData =
  | { status: "ok"; product: ProductDetail; related: Product[] }
  | { status: "missing" }
  | { status: "error" };

export async function getProductPageData(slug: string): Promise<ProductPageData> {
  "use cache";
  cacheLife("minutes");
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return { status: "missing" };
  const { status, data } = await getJsonWithStatus<{ product: ProductDetail }>(`/products/${slug}`);
  if (status === 404 || status === 400) return { status: "missing" };
  if (!data?.product) {
    cacheLife("seconds");
    return { status: "error" };
  }
  const product = data.product;
  const list = await getJson<{ items: Product[] }>(`/products?category=${encodeURIComponent(product.category.slug)}&limit=5`);
  const related = (list?.items ?? []).filter((item) => item._id !== product._id).slice(0, 4);
  return { status: "ok", product, related };
}

export async function getProductForSeo(slug: string): Promise<SeoProduct | null> {
  const page = await getProductPageData(slug);
  return page.status === "ok" ? page.product : null;
}

// Reads every page of a public list (the API returns at most 50 per page) until totalPages.
// Capped at 200 pages (10,000 items) so a broken pagination answer can't loop forever.
const getAllPages = async <T>(path: string): Promise<T[]> => {
  const items: T[] = [];
  for (let page = 1; page <= 200; page++) {
    const data = await getJson<{ items: T[]; pagination: { totalPages?: number } }>(`${path}${path.includes("?") ? "&" : "?"}limit=50&page=${page}`);
    if (!data) break;
    items.push(...data.items);
    if (page >= (data.pagination?.totalPages ?? 1) || data.items.length === 0) break;
  }
  return items;
};

// Every active category, as the catalogue uses them (the public list only returns active ones).
export async function getCatalogCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  return getAllPages<Category>("/categories");
}

export async function getCategoriesForSeo(): Promise<SeoCategory[]> {
  return (await getCatalogCategories()).map((c) => ({ name: c.name, slug: c.slug }));
}

// The shop's first page, rendered on the server so product names, prices and links are in the HTML.
// Same request the catalogue would make in the browser (page 1, CATALOG_PAGE_SIZE, optional category).
export async function getCatalogFirstPage(
  categorySlug: string | null
): Promise<{ products: Product[]; pagination: Pagination } | null> {
  "use cache";
  cacheLife("minutes");
  const query = `?page=1&limit=${CATALOG_PAGE_SIZE}${categorySlug ? `&category=${encodeURIComponent(categorySlug)}` : ""}`;
  const data = await getJson<{ items: Product[]; pagination: Pagination }>(`/products${query}`);
  if (!data) {
    cacheLife("seconds");
    return null;
  }
  return { products: data.items, pagination: data.pagination };
}

// The home page's product sections, rendered on the server so AI crawlers and search engines (which
// mostly don't run JavaScript) see real products and prices. Same requests the sections would make in
// the browser. null when the API can't be reached: the sections then load in the browser, as before.
export type HomeSections = { featured: Product[]; offers: { items: Product[]; total: number } };
export async function getHomeSections(): Promise<HomeSections | null> {
  "use cache";
  cacheLife("minutes");
  const [featured, offers] = await Promise.all([
    getJson<{ items: Product[] }>(`/products?featured=true&limit=${HOME_FEATURED_COUNT}`),
    getJson<{ items: Product[]; pagination: Pagination }>(`/products?onSale=true&limit=${HOME_OFFER_COUNT}`),
  ]);
  if (!featured || !offers) {
    cacheLife("seconds");
    return null;
  }
  return { featured: featured.items, offers: { items: offers.items, total: offers.pagination.total } };
}

// The sitemap's products and categories, as the API decides (GET /products/sitemap): only what may be
// indexed. null when the API can't be reached, so the sitemap keeps its static pages.
export type SitemapEntries = { products: { slug: string; updatedAt: string }[]; categories: { slug: string; updatedAt: string }[] };
export async function getSitemapEntries(): Promise<SitemapEntries | null> {
  "use cache";
  cacheLife("hours");
  return getJson<SitemapEntries>("/products/sitemap");
}
