"use client";

// Product fields the backend has (backend/API.md → Products). Prices are typed in euros and sent as
// integer cents. The backend enforces the rest: the offer price must be below the regular price and
// below the lowest price of the last 30 days (EU Omnibus rule); images must be this store's uploads.
// Free-text badges were removed (decision 2026-11-18): an offer shows through its crossed-out price.
// Checks and API-error mapping live in lib/admin-product-form (unit-tested); each field shows its own error.
import { useEffect, useRef, useState, type SubmitEvent } from "react";

import ProductImageUpload from "./ProductImageUpload";
import {
  PRODUCT_FIELD_ORDER,
  productSaveErrors,
  stockReasonProblem,
  STOCK_REASON_MAX,
  validateProductForm,
  type ProductField,
  type ProductFieldErrors,
  type ProductFormValues,
} from "@/lib/admin-product-form";
import { centsToEuroInput } from "@/lib/money";
import { listAdminCategories } from "@/services/admin.services";
import type { AdminCategory } from "@/types/category";
import type { AdminProduct, ProductImage, ProductWriteInput } from "@/types/product";

type ProductFormProps = {
  mode: "add" | "edit";
  initialData?: AdminProduct;
  // Resolves when saved; rejects with the API error (shown on its field) or another error. The
  // reason is the admin's optional note for a stock change (edit only; empty otherwise).
  onSubmit: (input: ProductWriteInput, stockReason: string) => Promise<void>;
  onCancel: () => void;
};

// The element each field's error points at (the image section is a group, not an input).
const FIELD_ID: Record<ProductField, string> = {
  nameEn: "p-nameEn",
  nameNp: "p-nameNp",
  category: "p-category",
  unit: "p-unit",
  sku: "p-sku",
  price: "p-price",
  offerPrice: "p-offerPrice",
  costPrice: "p-costPrice",
  stock: "p-stock",
  shopRating: "p-rating",
  images: "p-images",
  description: "p-description",
};

export default function ProductForm({ mode, initialData, onSubmit, onCancel }: ProductFormProps) {
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [categoryError, setCategoryError] = useState("");

  const [formData, setFormData] = useState<ProductFormValues>({
    nameEn: initialData?.nameEn ?? "",
    nameNp: initialData?.nameNp ?? "",
    category: initialData?.category._id ?? "",
    price: centsToEuroInput(initialData?.price),
    offerPrice: centsToEuroInput(initialData?.offerPrice),
    costPrice: centsToEuroInput(initialData?.costPrice),
    unit: initialData?.unit ?? "",
    stock: initialData?.stock?.toString() ?? "0",
    sku: initialData?.sku ?? "",
    description: initialData?.description ?? "",
    shopRating: initialData?.shopRating?.toString() ?? "",
    isFeatured: initialData?.isFeatured ?? false,
    isActive: initialData?.isActive ?? true,
  });
  const [images, setImages] = useState<ProductImage[]>(initialData?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProductFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [stockReason, setStockReason] = useState("");
  const [stockReasonError, setStockReasonError] = useState("");
  // The reason field appears only while an edit changes the stock (it goes to the stock history).
  const stockChanged =
    mode === "edit" && initialData !== undefined && formData.stock.trim() !== String(initialData.stock);
  // Set synchronously, so a fast double click can't send the product twice before `saving` re-renders.
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    listAdminCategories(controller.signal)
      .then(setCategories)
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === "AbortError")) setCategoryError("Categories couldn't load.");
      });
    return () => controller.abort();
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    // Editing a field clears its error; the next save checks it again.
    if (name in fieldErrors) {
      setFieldErrors((previous) => {
        const next = { ...previous };
        delete next[name as ProductField];
        return next;
      });
    }
  }

  // The field to focus once React has rendered the messages and re-enabled the form: a field inside
  // the disabled fieldset can't take focus, so this waits for the render that turns `saving` off.
  const pendingFocus = useRef<ProductField | null>(null);
  const focusFirstError = (errors: ProductFieldErrors) => {
    pendingFocus.current = PRODUCT_FIELD_ORDER.find((field) => errors[field]) ?? null;
  };
  useEffect(() => {
    if (saving || !pendingFocus.current) return;
    document.getElementById(FIELD_ID[pendingFocus.current])?.focus();
    pendingFocus.current = null;
  }, [saving, fieldErrors]);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || uploading) return;
    setFormError("");

    const { input, errors } = validateProductForm(formData, images);
    setFieldErrors(errors);
    if (!input) {
      focusFirstError(errors);
      return;
    }
    const reasonProblem = stockChanged ? stockReasonProblem(stockReason) : undefined;
    setStockReasonError(reasonProblem ?? "");
    if (reasonProblem) {
      document.getElementById("p-stock-reason")?.focus();
      return;
    }

    submitting.current = true;
    setSaving(true);
    try {
      await onSubmit(input, stockChanged ? stockReason : "");
      // Saved: the page navigates away; the form stays locked meanwhile.
    } catch (err) {
      const { fields, form } = productSaveErrors(err);
      setFieldErrors(fields);
      setFormError(form);
      focusFirstError(fields);
      submitting.current = false;
      setSaving(false);
    }
  }

  const activeCategories = (categories ?? []).filter((c) => c.isActive || c._id === formData.category);
  const inputClass = (field: ProductField) =>
    `w-full rounded-lg border bg-white px-4 py-3 text-sm text-gray-800 outline-none transition ${
      fieldErrors[field] ? "border-red-600 focus:border-red-600" : "border-gray-200 focus:border-black"
    }`;
  const labelClass = "mb-2 block text-sm font-medium text-gray-700";
  // Props tying an input to its error message, for screen readers.
  const describe = (field: ProductField, hint?: string) => ({
    "aria-invalid": fieldErrors[field] ? true : undefined,
    "aria-describedby": [fieldErrors[field] && `${FIELD_ID[field]}-error`, hint].filter(Boolean).join(" ") || undefined,
  });
  const fieldError = (field: ProductField) =>
    fieldErrors[field] ? (
      <p id={`${FIELD_ID[field]}-error`} className="mt-1 text-xs text-red-700">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
      <fieldset disabled={saving} className="min-w-0 space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="p-nameEn" className={labelClass}>
              Product Name (English) *
            </label>
            <input id="p-nameEn" type="text" name="nameEn" value={formData.nameEn} onChange={handleChange} placeholder="Basmati Rice" maxLength={150} className={inputClass("nameEn")} {...describe("nameEn", mode === "edit" ? "p-nameEn-hint" : undefined)} />
            {fieldError("nameEn")}
            {mode === "edit" && <p id="p-nameEn-hint" className="mt-1 text-xs text-gray-600">The web address was set from the first name and doesn&apos;t change.</p>}
          </div>
          <div>
            <label htmlFor="p-nameNp" className={labelClass}>
              Product Name (Nepali) *
            </label>
            <input id="p-nameNp" type="text" name="nameNp" value={formData.nameNp} onChange={handleChange} placeholder="बासमती चामल" maxLength={150} className={inputClass("nameNp")} {...describe("nameNp")} />
            {fieldError("nameNp")}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <label htmlFor="p-category" className={labelClass}>
              Category *
            </label>
            <select id="p-category" name="category" value={formData.category} onChange={handleChange} className={inputClass("category")} {...describe("category")}>
              <option value="">{categories === null && !categoryError ? "Loading categories..." : "Select category"}</option>
              {activeCategories.map((category) => (
                <option key={category._id} value={category._id}>
                  {category.name}
                  {category.isActive ? "" : " (hidden)"}
                </option>
              ))}
            </select>
            {fieldError("category")}
            {categoryError && <p className="mt-2 text-xs text-red-700">{categoryError}</p>}
            {categories !== null && activeCategories.length === 0 && (
              <p className="mt-2 text-xs text-orange-700">No visible categories available. Create or show a category first.</p>
            )}
          </div>
          <div>
            <label htmlFor="p-unit" className={labelClass}>
              Unit *
            </label>
            <input id="p-unit" type="text" name="unit" value={formData.unit} onChange={handleChange} placeholder="1 kg, 500 ml, 1 pack..." maxLength={50} className={inputClass("unit")} {...describe("unit")} />
            {fieldError("unit")}
          </div>
          <div>
            <label htmlFor="p-sku" className={labelClass}>
              SKU
            </label>
            <input id="p-sku" type="text" name="sku" value={formData.sku} onChange={handleChange} placeholder="Optional, e.g. RICE-1KG" maxLength={64} autoCapitalize="characters" spellCheck={false} className={inputClass("sku")} {...describe("sku", "p-sku-hint")} />
            {fieldError("sku")}
            <p id="p-sku-hint" className="mt-1 text-xs text-gray-600">Your own product code. Unique; saved in capitals.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
          <div>
            <label htmlFor="p-price" className={labelClass}>
              Regular Price (€) *
            </label>
            <input id="p-price" type="text" inputMode="decimal" name="price" value={formData.price} onChange={handleChange} placeholder="4.50" className={inputClass("price")} {...describe("price")} />
            {fieldError("price")}
          </div>
          <div>
            <label htmlFor="p-offerPrice" className={labelClass}>
              Offer Price (€)
            </label>
            <input id="p-offerPrice" type="text" inputMode="decimal" name="offerPrice" value={formData.offerPrice} onChange={handleChange} placeholder="Empty for none" className={inputClass("offerPrice")} {...describe("offerPrice", "p-offerPrice-hint")} />
            {fieldError("offerPrice")}
            <p id="p-offerPrice-hint" className="mt-1 text-xs text-gray-600">Must be below the lowest price of the last 30 days.</p>
          </div>
          <div>
            <label htmlFor="p-costPrice" className={labelClass}>
              Purchase Cost (€)
            </label>
            <input id="p-costPrice" type="text" inputMode="decimal" name="costPrice" value={formData.costPrice} onChange={handleChange} placeholder="Empty if unknown" className={inputClass("costPrice")} {...describe("costPrice", "p-costPrice-hint")} />
            {fieldError("costPrice")}
            <p id="p-costPrice-hint" className="mt-1 text-xs text-gray-600">Admin only, never shown to customers. Used for gross profit on orders placed from now on.</p>
          </div>
          <div>
            <label htmlFor="p-stock" className={labelClass}>
              Available Stock *
            </label>
            <input id="p-stock" type="number" name="stock" value={formData.stock} onChange={handleChange} min="0" step="1" className={inputClass("stock")} {...describe("stock")} />
            {fieldError("stock")}
            {stockChanged && (
              <div className="mt-3">
                <label htmlFor="p-stock-reason" className={labelClass}>
                  Reason for the stock change (optional)
                </label>
                <input
                  id="p-stock-reason"
                  type="text"
                  value={stockReason}
                  onChange={(e) => {
                    setStockReason(e.target.value);
                    setStockReasonError("");
                  }}
                  maxLength={STOCK_REASON_MAX}
                  placeholder="Delivery, recount, damaged…"
                  aria-invalid={stockReasonError ? true : undefined}
                  aria-describedby={stockReasonError ? "p-stock-reason-error" : undefined}
                  className={`w-full rounded-lg border bg-white px-4 py-3 text-sm text-gray-800 outline-none transition ${
                    stockReasonError ? "border-red-600 focus:border-red-600" : "border-gray-200 focus:border-black"
                  }`}
                />
                {stockReasonError && (
                  <p id="p-stock-reason-error" className="mt-1 text-xs text-red-700">
                    {stockReasonError}
                  </p>
                )}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="p-rating" className={labelClass}>
              Shop Rating (1–5)
            </label>
            <input id="p-rating" type="number" name="shopRating" value={formData.shopRating} onChange={handleChange} min="1" max="5" step="0.1" placeholder="Empty for none" className={inputClass("shopRating")} {...describe("shopRating")} />
            {fieldError("shopRating")}
          </div>
        </div>

        <div id="p-images" tabIndex={-1} className="outline-none">
          <ProductImageUpload images={images} onChange={setImages} onUploadingChange={setUploading} />
          {fieldError("images")}
        </div>

        <div>
          <label htmlFor="p-description" className={labelClass}>
            Product Description
          </label>
          <textarea id="p-description" name="description" value={formData.description} onChange={handleChange} placeholder="Enter product description..." rows={4} maxLength={5000} className={inputClass("description")} {...describe("description")} />
          {fieldError("description")}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-gray-200 p-4">
            <span>
              <span className="block text-sm font-medium text-gray-800">Visible in the shop</span>
              <span className="mt-1 block text-xs text-gray-600">Hidden products stay in the admin list.</span>
            </span>
            <input
              type="checkbox"
              checked={formData.isActive}
              onChange={(e) => setFormData((previous) => ({ ...previous, isActive: e.target.checked }))}
              className="h-4 w-4 accent-black"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-gray-200 p-4">
            <span>
              <span className="block text-sm font-medium text-gray-800">Featured</span>
              <span className="mt-1 block text-xs text-gray-600">Shown in Featured Products on the home page.</span>
            </span>
            <input
              type="checkbox"
              checked={formData.isFeatured}
              onChange={(e) => setFormData((previous) => ({ ...previous, isFeatured: e.target.checked }))}
              className="h-4 w-4 accent-black"
            />
          </label>
        </div>
      </fieldset>

      {Object.keys(fieldErrors).length > 0 && !formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Please fix the highlighted {Object.keys(fieldErrors).length === 1 ? "field" : "fields"}.
        </p>
      )}
      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 border-t border-gray-200 pt-5">
        <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition hover:bg-gray-100">
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || uploading || (categories !== null && activeCategories.length === 0)}
          aria-busy={saving || undefined}
          className="rounded-lg bg-black px-6 py-3 text-sm font-medium text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : uploading ? "Uploading image..." : mode === "add" ? "Add Product" : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
