// Public catalogue calls (backend/API.md → Products, Categories).
import { apiFetch } from "../lib/api/client.ts";
import { toQueryString } from "../lib/api/query.ts";
import { collectAllPages } from "../lib/pagination.ts";
import type { Paginated } from "@/types/api";
import type { Category } from "@/types/category";
import type { Product, ProductDetail, ProductListQuery } from "@/types/product";

// Newest first, or by relevance when `q` is set. The backend has no sort or price filter (Q1).
// featured and onSale are only sent when true: the backend has no "not featured" or "not on sale"
// filter, and rejects any other value.
export const listProducts = (query: ProductListQuery = {}, signal?: AbortSignal) =>
  apiFetch<Paginated<Product>>(
    `/products${toQueryString({
      ...query,
      q: query.q?.trim() || undefined,
      featured: query.featured || undefined,
      onSale: query.onSale || undefined,
    })}`,
    { signal }
  );

export const getProduct = async (slug: string, signal?: AbortSignal): Promise<ProductDetail> =>
  (await apiFetch<{ product: ProductDetail }>(`/products/${encodeURIComponent(slug)}`, { signal })).product;

// Every visible category, across as many pages as needed: 50 is the backend's maximum page size,
// and a single page would silently drop categories past the 50th. pageSize is only for tests.
export const listCategories = (signal?: AbortSignal, pageSize = 50): Promise<Category[]> =>
  collectAllPages((page) =>
    apiFetch<Paginated<Category>>(`/categories${toQueryString({ page, limit: pageSize })}`, { signal }),
    20,
    (category) => category._id
  );

// The category tiles on /categories. GET /categories carries no counts, so each category gets one small
// product request (limit=1): the backend's pagination total is the real number of visible products.
// The tile shows the category's own image when it has one (from GET /categories), otherwise the newest
// product's first image. A category whose request fails keeps its tile and own image, without a count.
export type CategoryOverview = { category: Category; productCount: number | null; imageUrl: string | null };

export const listCategoryOverview = async (signal?: AbortSignal): Promise<CategoryOverview[]> => {
  const categories = await listCategories(signal);
  const pages = await Promise.allSettled(
    categories.map((category) => listProducts({ category: category.slug, limit: 1 }, signal))
  );
  signal?.throwIfAborted();
  return categories.map((category, index) => {
    const page = pages[index];
    // The category's own image first (from GET /categories, no extra request), then the newest
    // product's photo; a category whose product request fails keeps its own image.
    const ownImage = category.image?.url ?? null;
    if (page.status === "rejected") return { category, productCount: null, imageUrl: ownImage };
    return {
      category,
      productCount: page.value.pagination.total,
      imageUrl: ownImage ?? page.value.items[0]?.images[0]?.url ?? null,
    };
  });
};
