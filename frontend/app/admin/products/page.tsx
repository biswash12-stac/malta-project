"use client";

// Admin products: GET /admin/products (hidden products included; search, category and visibility
// filters run on the server), PATCH /products/:id for visibility, and archive / restore
// (POST /admin/products/:id/archive and /restore): archived products leave this list and the shop,
// and appear under Archived. The backend refuses to archive a product that is in an open order.

import { useEffect, useState } from "react";
import ProductImage from "@/components/ui/ProductImage";
import Link from "next/link";
import { Archive, Eye, EyeOff, Package, PackageSearch, Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";

import ArchiveDialog from "@/components/admin/ArchiveDialog";
import PermanentDeleteDialog from "@/components/admin/products/PermanentDeleteDialog";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { LOW_STOCK_MAX } from "@/lib/admin-product-form";
import { formatPrice } from "@/lib/money";
import {
  archiveProduct,
  deleteProductPermanently,
  listAdminCategories,
  listAdminProducts,
  restoreProduct,
  updateProduct,
  type AdminProductSort,
} from "@/services/admin.services";
import type { Pagination } from "@/types/api";
import type { AdminCategory } from "@/types/category";
import type { AdminProduct } from "@/types/product";
import TableScroll from "@/components/admin/TableScroll";

const PAGE_SIZE = 20;

export default function AdminProductsPage() {
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";

  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [counts, setCounts] = useState<{ visible: number; hidden: number; archived: number } | null>(null);
  // "active": the normal list; "archived": archived products only, each with Unarchive and Delete permanently.
  const [view, setView] = useState<"active" | "archived">("active");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [visibility, setVisibility] = useState<"" | "true" | "false">("");
  const [stockStatus, setStockStatus] = useState<"" | "low" | "out">("");
  // "": newest first, or most relevant first while searching.
  const [sort, setSort] = useState<"" | AdminProductSort>("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<AdminProduct | null>(null); // the one to archive
  const [archiveError, setArchiveError] = useState("");
  const [deleting, setDeleting] = useState<AdminProduct | null>(null); // the archived one to delete permanently
  const [deleteError, setDeleteError] = useState("");
  const [result, setResult] = useState<{ key: string; products: AdminProduct[]; pagination: Pagination | null; error: string } | null>(null);

  const requestKey = `${view}|${query}|${category}|${visibility}|${stockStatus}|${sort}|${page}|${reloadKey}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    listAdminCategories(controller.signal).then(setCategories).catch(() => {});
    Promise.all([
      listAdminProducts({ isActive: true, limit: 1 }, controller.signal),
      listAdminProducts({ isActive: false, limit: 1 }, controller.signal),
      listAdminProducts({ archived: true, limit: 1 }, controller.signal),
    ])
      .then(([shown, hidden, archived]) =>
        setCounts({ visible: shown.pagination.total, hidden: hidden.pagination.total, archived: archived.pagination.total })
      )
      .catch(() => {});
    return () => controller.abort();
  }, [isAdmin, reloadKey]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    listAdminProducts(
      {
        page,
        limit: PAGE_SIZE,
        q: query,
        category: category || undefined,
        isActive: visibility === "" ? undefined : visibility === "true",
        stockStatus: stockStatus || undefined,
        sort: sort || undefined,
        archived: view === "archived" || undefined,
      },
      controller.signal
    )
      .then((data) => setResult({ key: requestKey, products: data.items, pagination: data.pagination, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({ key: requestKey, products: [], pagination: null, error: apiErrorMessage(err) });
      });
    return () => controller.abort();
  }, [isAdmin, view, query, category, visibility, stockStatus, sort, page, requestKey]);

  const loading = result?.key !== requestKey;
  const products = result?.products ?? [];
  const pagination = result?.pagination ?? null;
  const listError = loading ? "" : (result?.error ?? "");

  const replace = (updated: AdminProduct) =>
    setResult((current) =>
      current ? { ...current, products: current.products.map((p) => (p._id === updated._id ? updated : p)) } : current
    );

  const handleToggleVisibility = async (product: AdminProduct) => {
    if (busyId) return;
    setBusyId(product._id);
    setActionError("");
    try {
      replace(await updateProduct(product._id, { isActive: !product.isActive }));
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // Archived and restored products leave the list being shown; the reload refreshes the counts.
  const removeRow = (id: string) =>
    setResult((current) => (current ? { ...current, products: current.products.filter((p) => p._id !== id) } : current));

  // A refusal (for example, the product is in an open order) stays in the dialog, so the reason is
  // read where the decision was made.
  const handleArchiveProduct = async () => {
    if (!selectedProduct || busyId) return;
    const product = selectedProduct;
    setBusyId(product._id);
    setArchiveError("");
    try {
      await archiveProduct(product._id);
      removeRow(product._id);
      setSelectedProduct(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setArchiveError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // The server decides: a product any order or stock record refers to is refused, and the reason
  // stays in the dialog. Deleted products leave the archived list.
  const handleDeletePermanently = async (typedName: string) => {
    if (!deleting || busyId) return;
    const product = deleting;
    setBusyId(product._id);
    setDeleteError("");
    try {
      await deleteProductPermanently(product._id, typedName);
      removeRow(product._id);
      setDeleting(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // No confirmation: unarchiving only puts the product back in the list, still hidden from the shop.
  const handleRestoreProduct = async (product: AdminProduct) => {
    if (busyId) return;
    setBusyId(product._id);
    setActionError("");
    try {
      await restoreProduct(product._id);
      removeRow(product._id);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading products...</p>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="mt-1 text-sm text-gray-600">Manage your store products, prices, stock and visibility.</p>
        </div>
        <Link
          href="/admin/products/add"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          <Plus size={18} />
          Add Product
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Count title="Total Products" value={counts ? counts.visible + counts.hidden : undefined} />
        <Count title="Visible" value={counts?.visible} />
        <Count title="Hidden" value={counts?.hidden} />
      </div>

      <div className="flex gap-2" role="group" aria-label="Which products to list">
        {(["active", "archived"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => {
              setView(option);
              setPage(1);
              setActionError("");
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              view === option ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {option === "active" ? "Products" : `Archived${counts ? ` (${counts.archived})` : ""}`}
          </button>
        ))}
      </div>
      {view === "archived" && (
        <p className="text-sm text-gray-600">
          Archived products are out of this list and the shop. Past orders keep their names and prices. Unarchiving a
          product brings it back here, still hidden until you show it. Products that never sold can be deleted
          permanently.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or SKU..."
            aria-label="Search products"
            className="w-full rounded-lg border border-gray-500 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-black"
          />
        </div>
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by category"
          className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-black"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
              {c.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
        <select
          value={visibility}
          onChange={(event) => {
            setVisibility(event.target.value as "" | "true" | "false");
            setPage(1);
          }}
          aria-label="Filter by visibility"
          className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-black"
        >
          <option value="">Visible and hidden</option>
          <option value="true">Visible only</option>
          <option value="false">Hidden only</option>
        </select>
        <select
          value={stockStatus}
          onChange={(event) => {
            setStockStatus(event.target.value as "" | "low" | "out");
            setPage(1);
          }}
          aria-label="Filter by stock"
          className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-black"
        >
          <option value="">Any stock</option>
          <option value="low">Low stock (1–{LOW_STOCK_MAX})</option>
          <option value="out">Out of stock</option>
        </select>
        <select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value as "" | AdminProductSort);
            setPage(1);
          }}
          aria-label="Sort products"
          className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-black"
        >
          <option value="">{query ? "Most relevant" : "Newest first"}</option>
          <option value="oldest">Oldest first</option>
          <option value="name-asc">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="stock-asc">Stock: low to high</option>
          <option value="stock-desc">Stock: high to low</option>
        </select>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <TableScroll label="Products table">
          <table className={`w-full min-w-225 text-left ${loading ? "opacity-60" : ""}`}>
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-5 py-4">Product</th>
                <th className="px-5 py-4">Category</th>
                <th className="px-5 py-4">Price</th>
                <th className="px-5 py-4">Offer</th>
                <th className="px-5 py-4">Stock</th>
                <th className="px-5 py-4">Visibility</th>
                <th className="px-5 py-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {/* First load: placeholder rows the height of real ones, so the table doesn't jump (CLS). */}
              {loading && products.length === 0 &&
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={`skeleton-${i}`} aria-hidden="true">
                    <td className="px-5 py-4" colSpan={7}>
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 animate-pulse rounded-lg bg-gray-100 motion-reduce:animate-none" />
                        <div className="h-4 w-1/3 animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
                      </div>
                    </td>
                  </tr>
                ))}
              {products.map((product) => (
                <tr key={product._id} className="hover:bg-gray-50">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100">
                        {product.images[0] ? (
                          <ProductImage src={product.images[0].url} alt={product.nameEn} sizes="48px" className="object-cover" />
                        ) : (
                          <PackageSearch size={20} className="text-gray-600" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">{product.nameEn}</p>
                        <p className="text-xs text-gray-600">
                          {product.nameNp} · {product.unit}
                          {product.sku && <span className="ml-2 font-mono text-gray-700">{product.sku}</span>}
                          {product.isFeatured && <span className="ml-2 font-semibold text-green-700">Featured</span>}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm text-gray-600">{product.category.name}</td>
                  <td className="px-5 py-4 text-sm font-semibold text-gray-900">{formatPrice(product.price)}</td>
                  <td className="px-5 py-4 text-sm text-gray-600">
                    {product.offerPrice !== null ? formatPrice(product.offerPrice) : "—"}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        product.stock === 0
                          ? "bg-red-50 text-red-700"
                          : product.stock <= LOW_STOCK_MAX
                            ? "bg-orange-50 text-orange-700"
                            : "bg-green-50 text-green-700"
                      }`}
                    >
                      {product.stock === 0 ? "Out of stock" : `${product.stock} units`}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        product.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {product.isActive ? "Visible" : "Hidden"}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      {view === "archived" ? (
                        <button
                          type="button"
                          onClick={() => void handleRestoreProduct(product)}
                          disabled={busyId !== null}
                          aria-label={`Unarchive ${product.nameEn}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                          Unarchive
                        </button>
                      ) : null}
                      {view === "archived" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError("");
                            setDeleting(product);
                          }}
                          disabled={busyId !== null}
                          aria-label={`Delete permanently: ${product.nameEn}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Delete permanently
                        </button>
                      ) : (
                        <>
                          <Link
                            href={`/admin/products/${product._id}/edit`}
                            aria-label={`Edit ${product.nameEn}`}
                            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-black"
                          >
                            <Pencil size={17} />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleToggleVisibility(product)}
                            disabled={busyId !== null}
                            aria-label={product.isActive ? `Hide ${product.nameEn}` : `Show ${product.nameEn}`}
                            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-black disabled:opacity-40"
                          >
                            {product.isActive ? <EyeOff size={17} /> : <Eye size={17} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setArchiveError("");
                              setSelectedProduct(product);
                            }}
                            disabled={busyId !== null}
                            aria-label={`Archive ${product.nameEn}`}
                            className="rounded-lg p-2 text-gray-600 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40"
                          >
                            <Archive size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError("");
                              setDeleting(product);
                            }}
                            disabled={busyId !== null}
                            title="Delete permanently"
                            aria-label={`Delete permanently: ${product.nameEn}`}
                            className="rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Trash2 size={17} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && products.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Package size={35} className="mx-auto mb-3 text-gray-300" />
                    {listError ? (
                      <span role="alert" className="text-sm text-gray-600">
                        {listError}{" "}
                        <button
                          type="button"
                          onClick={() => setReloadKey((key) => key + 1)}
                          className="inline-flex items-center gap-1 font-semibold text-black hover:underline"
                        >
                          <RefreshCw size={14} /> Try again
                        </button>
                      </span>
                    ) : (
                      <p className="text-sm text-gray-600">No products found.</p>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <nav aria-label="Product pages" className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-gray-600">
            Page {page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage(page + 1)}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}

      {deleting && (
        <PermanentDeleteDialog
          productName={deleting.nameEn}
          busy={busyId === deleting._id}
          error={deleteError}
          onCancel={() => setDeleting(null)}
          onConfirm={(typedName) => void handleDeletePermanently(typedName)}
        />
      )}

      {selectedProduct && (
        <ArchiveDialog
          title={`Archive ${selectedProduct.nameEn}?`}
          confirmLabel="Archive product"
          busy={busyId === selectedProduct._id}
          error={archiveError}
          onCancel={() => setSelectedProduct(null)}
          onConfirm={() => void handleArchiveProduct()}
        >
          <p>
            It leaves this list and the shop. Past orders keep its name, size and price. You can restore it from
            Archived.
          </p>
          <p>A product in an open order can&apos;t be archived until that order is delivered or cancelled.</p>
        </ArchiveDialog>
      )}
    </div>
  );
}

function Count({ title, value }: { title: string; value: number | undefined }) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-3 sm:p-5">
      <p className="text-xs text-gray-600 sm:text-sm">{title}</p>
      <p className="mt-2 text-2xl font-bold text-gray-900 sm:mt-3 sm:text-3xl">{value ?? "…"}</p>
    </div>
  );
}
