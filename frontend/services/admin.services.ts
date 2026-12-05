// Admin calls (backend/API.md → Admin orders and stats, Products, Categories, Image uploads).
// Every one of these is checked on the server (requireAuth + requireRole("admin")); the admin
// layout's guard only decides what's shown.
import { apiFetch } from "../lib/api/client.ts";
import { toQueryString as qs } from "../lib/api/query.ts";
import { collectAllPages } from "../lib/pagination.ts";
import type { Paginated } from "@/types/api";
import type { SalesAnalytics } from "@/types/analytics";
import type { AdminCategory, CategoryImage } from "@/types/category";
import type { AdminOrder, AdminOrderSummary, AdminStats, OrderStatus } from "@/types/order";
import type { AdminProduct, ProductWriteInput, StockAdjustment, UploadSignature } from "@/types/product";
import type { AdminUser, AdminUserDetail } from "@/types/user";

// ---- Orders ----

export type AdminOrderQuery = {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  from?: string; // ISO date-time with an offset
  to?: string;
  q?: string; // an exact order number or phone
  archived?: boolean; // true: only archived orders; otherwise they're left out
};

export const getAdminStats = (signal?: AbortSignal) => apiFetch<AdminStats>("/admin/stats", { signal });

// Sales & Analytics for Malta days from..to, both inclusive (YYYY-MM-DD, at most two years).
export const getSalesAnalytics = (from: string, to: string, signal?: AbortSignal) =>
  apiFetch<SalesAnalytics>(`/admin/analytics${qs({ from, to })}`, { signal });

export const listAdminOrders = (query: AdminOrderQuery = {}, signal?: AbortSignal) =>
  apiFetch<Paginated<AdminOrderSummary>>(`/admin/orders${qs({ ...query, q: query.q?.trim() || undefined })}`, {
    signal,
  });

export const getAdminOrder = async (id: string, signal?: AbortSignal): Promise<AdminOrder> =>
  (await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}`, { signal })).order;

// 409 INVALID_STATUS_TRANSITION outside the allowed path. Cancelling returns the stock.
export const updateOrderStatus = async (id: string, status: OrderStatus, note?: string): Promise<AdminOrder> =>
  (
    await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: note?.trim() ? { status, note: note.trim() } : { status },
    })
  ).order;

// date: "YYYY-MM-DD", or null to clear. Not allowed once the order is delivered or cancelled (409).
export const setOrderDeliveryDate = async (id: string, date: string | null): Promise<AdminOrder> =>
  (
    await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}/delivery-date`, {
      method: "PATCH",
      body: { estimatedDeliveryDate: date },
    })
  ).order;

// Archive (soft delete), admin-side only: only a cancelled, unpaid order (409 ORDER_NOT_ARCHIVABLE).
// The customer still sees it in their own history.
export const archiveOrder = async (id: string): Promise<AdminOrder> =>
  (await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}/archive`, { method: "POST" })).order;

export const restoreOrder = async (id: string): Promise<AdminOrder> =>
  (await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}/restore`, { method: "POST" })).order;

// Only once the order is delivered, and only once (409 otherwise).
export const markOrderPaid = async (id: string): Promise<AdminOrder> =>
  (
    await apiFetch<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(id)}/payment`, {
      method: "PATCH",
      body: { paymentStatus: "paid" },
    })
  ).order;

// ---- Categories ----

// Every category, hidden ones included, across as many pages as needed (50 per page at most).
// pageSize is only for tests.
export const listAdminCategories = (signal?: AbortSignal, pageSize = 50): Promise<AdminCategory[]> =>
  collectAllPages((page) =>
    apiFetch<Paginated<AdminCategory>>(`/admin/categories${qs({ page, limit: pageSize })}`, { signal }),
    20,
    (category) => category._id
  );

export const createCategory = async (name: string, image?: CategoryImage | null): Promise<AdminCategory> =>
  (
    await apiFetch<{ category: AdminCategory }>("/categories", {
      method: "POST",
      body: { name: name.trim(), ...(image && { image }) },
    })
  ).category;

export const updateCategory = async (
  id: string,
  // image: a new upload replaces the current one; null removes it.
  changes: { name?: string; isActive?: boolean; image?: CategoryImage | null }
): Promise<AdminCategory> =>
  (
    await apiFetch<{ category: AdminCategory }>(`/categories/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: changes,
    })
  ).category;

// A soft delete: the category and its products are hidden; reactivating restores them.
export const deleteCategory = (id: string) =>
  apiFetch<null>(`/categories/${encodeURIComponent(id)}`, { method: "DELETE" });

// Permanent deletion (DELETE /admin/categories/:id): empty categories only, after typing the exact name.
// deleteCategory above only hides the category.
export const deleteCategoryPermanently = (id: string, confirmName: string) =>
  apiFetch<null>(`/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE", body: { confirmName } });

// ---- Products ----

// The admin list's sorts (backend: product.schema.ts → ADMIN_PRODUCT_SORTS). Without one: newest first,
// or most relevant first while searching.
export type AdminProductSort =
  | "newest"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "price-asc"
  | "price-desc"
  | "stock-asc"
  | "stock-desc";

export type AdminProductQuery = {
  page?: number;
  limit?: number;
  q?: string; // names, description words, or an exact SKU
  category?: string;
  isActive?: boolean;
  stockStatus?: "low" | "out"; // low: 1–5 units left; out: 0
  sort?: AdminProductSort;
  archived?: boolean; // true: only archived products; otherwise they're left out
};

export const listAdminProducts = (query: AdminProductQuery = {}, signal?: AbortSignal) =>
  apiFetch<Paginated<AdminProduct>>(`/admin/products${qs({ ...query, q: query.q?.trim() || undefined })}`, {
    signal,
  });

// Admin stock changes of one product, newest first (orders change stock without an entry here).
export const getStockHistory = (id: string, page = 1, limit = 20, signal?: AbortSignal) =>
  apiFetch<Paginated<StockAdjustment>>(`/admin/products/${encodeURIComponent(id)}/stock-history${qs({ page, limit })}`, {
    signal,
  });

export const getAdminProduct = async (id: string, signal?: AbortSignal): Promise<AdminProduct> =>
  (await apiFetch<{ product: AdminProduct }>(`/admin/products/${encodeURIComponent(id)}`, { signal })).product;

export const createProduct = async (input: ProductWriteInput): Promise<AdminProduct> =>
  (await apiFetch<{ product: AdminProduct }>("/products", { method: "POST", body: input })).product;

export const updateProduct = async (id: string, changes: Partial<ProductWriteInput>): Promise<AdminProduct> =>
  (
    await apiFetch<{ product: AdminProduct }>(`/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: changes,
    })
  ).product;

// A soft delete.
export const deleteProduct = (id: string) => apiFetch<null>(`/products/${encodeURIComponent(id)}`, { method: "DELETE" });

// Archive (soft delete): out of the admin list and the shop, record kept. 409 PRODUCT_IN_OPEN_ORDERS
// while an open order contains it, 409 PRODUCT_ARCHIVED if it already is.
export const archiveProduct = async (id: string): Promise<AdminProduct> =>
  (await apiFetch<{ product: AdminProduct }>(`/admin/products/${encodeURIComponent(id)}/archive`, { method: "POST" }))
    .product;

// Back in the admin list, still hidden from the shop until shown again.
export const restoreProduct = async (id: string): Promise<AdminProduct> =>
  (await apiFetch<{ product: AdminProduct }>(`/admin/products/${encodeURIComponent(id)}/restore`, { method: "POST" }))
    .product;

// Permanent deletion of an archived product, after the admin typed its exact name. 409
// PRODUCT_HAS_HISTORY when any order or stock record refers to it (it stays archived then);
// 409 PRODUCT_NOT_ARCHIVED for an active product.
export const deleteProductPermanently = (id: string, confirmName: string) =>
  apiFetch<null>(`/admin/products/${encodeURIComponent(id)}`, { method: "DELETE", body: { confirmName } });

// ---- Image uploads ----

// One signature covers exactly one file, at the server-chosen publicId (503 if Cloudinary isn't set up).
// A category image is signed into categories/; without a purpose the file goes to products/.
export const getUploadSignature = (purpose: "product" | "category" = "product") =>
  apiFetch<UploadSignature>("/admin/uploads/signature", {
    method: "POST",
    ...(purpose === "category" && { body: { purpose } }),
  });

// ---- Customers (read-only) ----

export type AdminUserQuery = { page?: number; limit?: number; q?: string; role?: AdminUser["role"] };

export const listAdminUsers = (query: AdminUserQuery = {}, signal?: AbortSignal) =>
  apiFetch<Paginated<AdminUser>>(`/admin/users${qs({ ...query, q: query.q?.trim() || undefined })}`, { signal });

export const getAdminUser = (id: string, signal?: AbortSignal) =>
  apiFetch<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`, { signal });
