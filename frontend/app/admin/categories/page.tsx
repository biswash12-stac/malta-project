"use client";

// Admin categories: GET /admin/categories (every page), PATCH and DELETE /categories/:id.
// The whole list is loaded, so searching and filtering it here is complete. Deleting is a soft delete:
// the category and its products are hidden, the same as switching visibility off.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle, Eye, EyeOff, Pencil, Plus, RefreshCw, Search, Tags, Trash2 } from "lucide-react";

import PermanentDeleteDialog from "@/components/admin/products/PermanentDeleteDialog";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { deleteCategoryPermanently, listAdminCategories, listAdminProducts, updateCategory } from "@/services/admin.services";
import type { AdminCategory } from "@/types/category";
import TableScroll from "@/components/admin/TableScroll";

export default function CategoriesPage() {
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";

  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "visible" | "hidden">("all");
  const [selectedCategory, setSelectedCategory] = useState<AdminCategory | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    listAdminCategories(controller.signal)
      .then((items) => {
        setCategories(items);
        setLoadError("");
        // Product totals per category, hidden products included.
        return Promise.all(
          items.map((c) =>
            listAdminProducts({ category: c._id, limit: 1 }, controller.signal).then(
              (page) => [c._id, page.pagination.total] as const
            )
          )
        ).then((pairs) => setProductCounts(Object.fromEntries(pairs)));
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadError(apiErrorMessage(err, "Could not load the categories."));
      });
    return () => controller.abort();
  }, [isAdmin, reloadKey]);

  const filteredCategories = useMemo(
    () =>
      (categories ?? []).filter((category) => {
        const matchesSearch = category.name.toLowerCase().includes(search.trim().toLowerCase());
        const matchesFilter =
          filter === "all" || (filter === "visible" && category.isActive) || (filter === "hidden" && !category.isActive);
        return matchesSearch && matchesFilter;
      }),
    [categories, search, filter]
  );

  const visibleCount = (categories ?? []).filter((c) => c.isActive).length;
  const hiddenCount = (categories ?? []).length - visibleCount;

  const replace = (updated: AdminCategory) =>
    setCategories((current) => current?.map((c) => (c._id === updated._id ? updated : c)) ?? current);

  const handleToggleVisibility = async (category: AdminCategory) => {
    if (busyId) return;
    setBusyId(category._id);
    setActionError("");
    try {
      replace(await updateCategory(category._id, { isActive: !category.isActive }));
    } catch (err) {
      setActionError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // Permanent deletion: the server refuses a category that still has products; its reason stays in the
  // dialog. Hiding is the Eye button, separately.
  const handleDeleteCategory = async (typedName: string) => {
    if (!selectedCategory || busyId) return;
    const category = selectedCategory;
    setBusyId(category._id);
    setDeleteError("");
    try {
      await deleteCategoryPermanently(category._id, typedName);
      setCategories((current) => current?.filter((c) => c._id !== category._id) ?? current);
      setSelectedCategory(null);
    } catch (err) {
      setDeleteError(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading categories...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
          <p className="mt-1 text-sm text-gray-600">Manage your product categories and their visibility.</p>
        </div>
        <Link
          href="/admin/categories/add"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          <Plus size={18} />
          Add Category
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Count title="Total Categories" value={categories?.length} icon={<Tags className="text-gray-600" size={20} />} />
        <Count title="Visible Categories" value={categories ? visibleCount : undefined} icon={<CheckCircle className="text-green-700" size={20} />} />
        <Count title="Hidden Categories" value={categories ? hiddenCount : undefined} icon={<AlertCircle className="text-orange-700" size={20} />} />
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search categories..."
            aria-label="Search categories"
            className="w-full rounded-lg border border-gray-500 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-black"
          />
        </div>
        <div className="flex gap-2">
          {(["all", "visible", "hidden"] as const).map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
              className={`rounded-lg px-4 py-2 text-sm font-medium capitalize transition ${
                filter === item ? "bg-black text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <TableScroll label="Categories table">
          <table className="w-full min-w-[750px] text-left">
            <thead className="bg-gray-50">
              <tr className="text-xs uppercase tracking-wide text-gray-600">
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Web address</th>
                <th className="px-6 py-4">Products</th>
                <th className="px-6 py-4">Visibility</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredCategories.map((category) => (
                <tr key={category._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-gray-900">{category.name}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">/categories?category={category.slug}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{productCounts[category._id] ?? "…"}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        category.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {category.isActive ? "Visible" : "Hidden"}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleVisibility(category)}
                        disabled={busyId !== null}
                        title={category.isActive ? "Hide category" : "Show category"}
                        aria-label={category.isActive ? `Hide ${category.name}` : `Show ${category.name}`}
                        className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-black disabled:opacity-40"
                      >
                        {category.isActive ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                      <Link
                        href={`/admin/categories/${category._id}/edit`}
                        title="Edit category"
                        aria-label={`Edit ${category.name}`}
                        className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-black"
                      >
                        <Pencil size={17} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setSelectedCategory(category);
                        }}
                        disabled={busyId !== null}
                        title="Delete permanently"
                        aria-label={`Delete permanently: ${category.name}`}
                        className="rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {categories !== null && filteredCategories.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-gray-600">
                    No categories found.
                  </td>
                </tr>
              )}
              {categories === null && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-gray-600">
                    {loadError ? (
                      <span role="alert">
                        {loadError}{" "}
                        <button
                          type="button"
                          onClick={() => setReloadKey((key) => key + 1)}
                          className="inline-flex items-center gap-1 font-semibold text-black hover:underline"
                        >
                          <RefreshCw size={14} /> Try again
                        </button>
                      </span>
                    ) : (
                      "Loading categories..."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
      </div>

      {selectedCategory && (
        <PermanentDeleteDialog
          kind="category"
          productName={selectedCategory.name}
          busy={busyId === selectedCategory._id}
          error={deleteError}
          onCancel={() => setSelectedCategory(null)}
          onConfirm={(typedName) => void handleDeleteCategory(typedName)}
        />
      )}
    </div>
  );
}

function Count({ title, value, icon }: { title: string; value: number | undefined; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600">{title}</p>
        {icon}
      </div>
      <p className="mt-3 text-3xl font-bold text-gray-900">{value ?? "…"}</p>
    </div>
  );
}
