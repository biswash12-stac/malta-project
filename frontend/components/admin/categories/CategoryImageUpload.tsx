"use client";

// One optional category image, uploaded straight to Cloudinary with a category signature (categories/
// folder) through the same helper as product images (lib/upload.ts: local check, signed upload, answer
// check). Choosing a file uploads it and shows the preview; the category itself changes only when the
// form is saved. Replacing or removing only changes the reference: the backend queues the old file and
// its cleanup deletes it later, so nothing is deleted from here.
import { useRef, useState, type ChangeEvent } from "react";
import ProductImage from "@/components/ui/ProductImage";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";

import { apiErrorMessage } from "@/lib/api/client";
import { uploadProductImage } from "@/lib/upload";
import { getUploadSignature } from "@/services/admin.services";
import type { CategoryImage } from "@/types/category";

type CategoryImageUploadProps = {
  image: CategoryImage | null;
  onChange: (image: CategoryImage | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  disabled?: boolean;
};

const getCategorySignature = () => getUploadSignature("category");

export default function CategoryImageUpload({ image, onChange, onUploadingChange, disabled }: CategoryImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  // The chosen file, shown from the computer (a blob: URL) until Cloudinary has it.
  const [pending, setPending] = useState<{ name: string; previewUrl: string } | null>(null);
  const busy = pending !== null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setError("");
    const previewUrl = URL.createObjectURL(file);
    setPending({ name: file.name, previewUrl });
    onUploadingChange?.(true);
    try {
      onChange(await uploadProductImage(file, { getSignature: getCategorySignature }));
    } catch (err) {
      // A 503 UPLOADS_NOT_CONFIGURED from the signature means Cloudinary isn't set up on the server.
      setError(err instanceof Error && !("code" in err) ? err.message : apiErrorMessage(err, "The image couldn't be uploaded."));
    } finally {
      URL.revokeObjectURL(previewUrl);
      setPending(null);
      onUploadingChange?.(false);
    }
  }

  const shown = pending?.previewUrl ?? image?.url;

  return (
    <div>
      <p id="category-image-label" className="mb-2 block text-sm font-semibold text-gray-700">
        Category Image <span className="font-normal text-gray-600">(optional)</span>
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-labelledby="category-image-label"
        onChange={(event) => void handleFileChange(event)}
        className="hidden"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {/* The same 4:3 shape as the shop's category cards, so the preview shows the real crop. */}
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-[#E9EDE4] sm:w-56">
          {shown ? (
            <ProductImage src={shown} alt={pending ? "" : "Current category image"} sizes="(min-width: 640px) 224px, 100vw" className={`object-cover ${pending ? "opacity-60" : ""}`} />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-gray-600">No image</div>
          )}
          {pending && (
            <span className="absolute inset-x-2 bottom-2 rounded-full bg-black/70 px-2 py-1 text-center text-[11px] font-semibold text-white">
              Uploading…
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {image ? <RefreshCw size={16} /> : <ImagePlus size={16} />}
            {image ? "Replace image" : "Upload image"}
          </button>
          {image && (
            <button
              type="button"
              disabled={busy || disabled}
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={16} />
              Remove image
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-gray-600">JPG, PNG or WebP, up to 5 MB and 6000 × 6000 pixels. Shown on the shop&apos;s Categories page.</p>
      <p role="status" className="sr-only">
        {pending ? `Uploading ${pending.name}` : ""}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
