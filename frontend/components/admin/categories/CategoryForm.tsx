"use client";

// Category fields the backend has: name (1–100), isActive and an optional image. A Nepali category
// name isn't stored by the backend yet (decision Q5), so this form doesn't ask for one.
import { useState, type SubmitEvent } from "react";
import { Save, X } from "lucide-react";

import CategoryImageUpload from "./CategoryImageUpload";
import type { CategoryFormValues } from "@/lib/admin-category-form";
import type { AdminCategory, CategoryImage } from "@/types/category";

export type { CategoryFormValues };

type CategoryFormProps = {
  mode: "add" | "edit";
  initialData?: AdminCategory;
  // Resolves when saved; rejects with a message to show (the backend's, e.g. a duplicate name).
  onSubmit: (values: CategoryFormValues) => Promise<void>;
  onCancel: () => void;
};

export default function CategoryForm({ mode, initialData, onSubmit, onCancel }: CategoryFormProps) {
  const [name, setName] = useState(initialData?.name ?? "");
  const [isActive, setIsActive] = useState(initialData?.isActive ?? true);
  const [image, setImage] = useState<CategoryImage | null>(initialData?.image ?? null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || uploading) return;
    setError("");

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter the category name.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({ name: trimmed, isActive, image });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the category.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-gray-200 bg-white p-6">
      <div>
        <label htmlFor="category-name" className="mb-2 block text-sm font-semibold text-gray-700">
          Category Name
        </label>
        <input
          id="category-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Fruits"
          maxLength={100}
          className="w-full rounded-lg border border-gray-500 px-4 py-3 text-sm outline-none transition focus:border-black"
        />
        <p className="mt-2 text-xs text-gray-600">The web address (slug) follows the name.</p>
      </div>

      <CategoryImageUpload image={image} onChange={setImage} onUploadingChange={setUploading} disabled={saving} />

      <div className="flex items-center justify-between rounded-lg border border-gray-200 p-4">
        <div>
          <p className="text-sm font-semibold text-gray-800">Category Visibility</p>
          <p className="mt-1 text-xs text-gray-600">
            Hiding a category also hides its products from the shop. Showing it again restores them.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label="Show this category in the shop"
          onClick={() => setIsActive((previous) => !previous)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${isActive ? "bg-green-600" : "bg-gray-300"}`}
        >
          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${isActive ? "left-6" : "left-1"}`} />
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
        >
          <X size={17} />
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Save size={17} />
          {saving ? "Saving..." : uploading ? "Uploading image..." : mode === "add" ? "Create Category" : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
