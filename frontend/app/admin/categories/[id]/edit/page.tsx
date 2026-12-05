"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useParams, useRouter } from "next/navigation";

import CategoryForm, { type CategoryFormValues } from "@/components/admin/categories/CategoryForm";
import { useAuth } from "@/context/AuthContext";
import { categoryChanges } from "@/lib/admin-category-form";
import { apiErrorMessage } from "@/lib/api/client";
import { listAdminCategories, updateCategory } from "@/services/admin.services";
import type { AdminCategory } from "@/types/category";

// There's no GET /admin/categories/:id, so the category is found in the admin list (every page).
export default function EditCategoryPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const isAdmin = !isLoading && user?.role === "admin";

  const [state, setState] = useState<
    { status: "loading" } | { status: "ready"; category: AdminCategory } | { status: "missing" | "error"; message: string }
  >({ status: "loading" });

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    listAdminCategories(controller.signal)
      .then((categories) => {
        const category = categories.find((c) => c._id === id);
        setState(category ? { status: "ready", category } : { status: "missing", message: "Category not found." });
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setState({ status: "error", message: apiErrorMessage(err, "Could not load the category.") });
      });
    return () => controller.abort();
  }, [isAdmin, id]);

  // Only changed fields are sent; PATCH needs at least one.
  const handleUpdateCategory = async (values: CategoryFormValues) => {
    if (state.status !== "ready") return;
    // A new image replaces the current one, a removed image is sent as null (lib/admin-category-form).
    const changes = categoryChanges(state.category, values);
    if (Object.keys(changes).length > 0) {
      try {
        await updateCategory(state.category._id, changes);
      } catch (err) {
        throw new Error(apiErrorMessage(err, "Could not save the category."));
      }
    }
    router.push("/admin/categories");
  };

  if (!isAdmin || state.status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/categories"
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-gray-600 transition hover:text-black"
        >
          <ArrowLeft size={17} />
          Back to Categories
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Edit Category</h1>
        <p className="mt-1 text-sm text-gray-600">Update the category name, image or visibility.</p>
      </div>

      {state.status === "ready" ? (
        <CategoryForm
          mode="edit"
          initialData={state.category}
          onSubmit={handleUpdateCategory}
          onCancel={() => router.push("/admin/categories")}
        />
      ) : (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.message}
        </p>
      )}
    </div>
  );
}
