"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

import CategoryForm, { type CategoryFormValues } from "@/components/admin/categories/CategoryForm";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { createCategory, updateCategory } from "@/services/admin.services";

// The admin layout already redirects non-admins; the API checks the role on every request.
export default function AddCategoryPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  // POST /categories takes a name and an optional image (a duplicate name is a 409). A hidden
  // category is created, then hidden with PATCH.
  const handleAddCategory = async (values: CategoryFormValues) => {
    try {
      const created = await createCategory(values.name, values.image);
      if (!values.isActive) await updateCategory(created._id, { isActive: false });
    } catch (err) {
      throw new Error(apiErrorMessage(err, "Could not create the category."));
    }
    router.push("/admin/categories");
  };

  if (isLoading || user?.role !== "admin") {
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
        <h1 className="text-2xl font-bold text-gray-900">Add New Category</h1>
        <p className="mt-1 text-sm text-gray-600">Create a new category for your products.</p>
      </div>

      <CategoryForm mode="add" onSubmit={handleAddCategory} onCancel={() => router.push("/admin/categories")} />
    </div>
  );
}
