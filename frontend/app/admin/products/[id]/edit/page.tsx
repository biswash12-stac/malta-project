"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pencil } from "lucide-react";

import ProductForm from "@/components/admin/products/ProductForm";
import StockHistory from "@/components/admin/products/StockHistory";
import { useAuth } from "@/context/AuthContext";
import { changedProductFields } from "@/lib/admin-product-form";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { getAdminProduct, updateProduct } from "@/services/admin.services";
import type { AdminProduct, ProductWriteInput } from "@/types/product";

type LoadState = { status: "loading" } | { status: "ready"; product: AdminProduct } | { status: "missing" | "error"; message: string };

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    getAdminProduct(id, controller.signal)
      .then((product) => setState({ status: "ready", product }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setState(
          err instanceof ApiError && (err.status === 404 || err.status === 400)
            ? { status: "missing", message: "Product not found." }
            : { status: "error", message: apiErrorMessage(err, "Could not load the product.") }
        );
      });
    return () => controller.abort();
  }, [isAdmin, id]);

  // Only the changed fields are sent; a stock change carries the stock this page loaded (expectedStock).
  // Errors go back to the form, which shows each on its field.
  const handleUpdateProduct = async (input: ProductWriteInput, stockReason: string) => {
    if (state.status !== "ready") return;
    const changes = changedProductFields(state.product, input, stockReason);
    if (Object.keys(changes).length > 0) {
      try {
        await updateProduct(state.product._id, changes);
      } catch (err) {
        // The stock moved (e.g. an order) since this page loaded: take the current stock as the new
        // starting point. The form keeps what the admin typed, so saving again is a deliberate choice
        // made against the real number. Nothing else of the edit was saved.
        if (err instanceof ApiError && err.code === "STOCK_CHANGED") {
          const currentStock = (err.details as { currentStock?: unknown } | undefined)?.currentStock;
          if (typeof currentStock === "number") {
            const product = state.product;
            setState({ status: "ready", product: { ...product, stock: currentStock } });
          }
        }
        throw err;
      }
    }
    router.push("/admin/products");
  };

  if (!isAdmin || state.status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading product...</p>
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
            <Pencil size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Edit Product</h1>
            <p className="mt-1 text-sm text-gray-600">
              {state.status === "ready" ? state.product.nameEn : "Update the product details."}
            </p>
          </div>
        </div>
      </div>

      {state.status === "ready" ? (
        <>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <ProductForm mode="edit" initialData={state.product} onSubmit={handleUpdateProduct} onCancel={() => router.push("/admin/products")} />
          </div>
          <StockHistory productId={state.product._id} />
        </>
      ) : (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.message}
        </p>
      )}
    </div>
  );
}
