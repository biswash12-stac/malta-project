"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, PackagePlus } from "lucide-react";

import ProductForm from "@/components/admin/products/ProductForm";
import { useAuth } from "@/context/AuthContext";
import { createProduct } from "@/services/admin.services";
import type { ProductWriteInput } from "@/types/product";

// The admin layout already redirects non-admins; the API checks the role on every request.
export default function AddProductPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  // A taken English name or SKU is a 409 and a rejected image a 400 with details.images: the form
  // shows each on its field, so the API error is passed through as it is.
  const handleAddProduct = async (input: ProductWriteInput) => {
    await createProduct(input);
    router.push("/admin/products");
  };

  if (isLoading || user?.role !== "admin") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/admin/products"
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-gray-600 transition hover:text-black"
        >
          <ArrowLeft size={17} />
          Back to Products
        </Link>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-gray-100 p-3">
            <PackagePlus size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Add New Product</h1>
            <p className="mt-1 text-sm text-gray-600">Create a product for your store.</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <ProductForm mode="add" onSubmit={handleAddProduct} onCancel={() => router.push("/admin/products")} />
      </div>
    </div>
  );
}
