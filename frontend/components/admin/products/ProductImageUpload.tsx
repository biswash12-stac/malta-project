"use client";

// Product images, uploaded straight to Cloudinary with a signature from the backend (lib/upload.ts).
// The list holds { url, publicId } pairs ready for the product save; the first image is the one the
// shop shows. Removing an image here only takes it off the product: the backend's cleanup job
// deletes files no product uses.
import { useRef, useState, type ChangeEvent } from "react";
import ProductPhoto from "@/components/ui/ProductImage";
import { Star, UploadCloud, X } from "lucide-react";

import { apiErrorMessage } from "@/lib/api/client";
import { uploadProductImage } from "@/lib/upload";
import { getUploadSignature } from "@/services/admin.services";
import type { ProductImage } from "@/types/product";

export const MAX_PRODUCT_IMAGES = 10; // backend limit

type ProductImageUploadProps = {
  images: ProductImage[];
  // A state setter: the finished upload is added with an updater, so changes made meanwhile stay.
  onChange: React.Dispatch<React.SetStateAction<ProductImage[]>>;
  onUploadingChange?: (uploading: boolean) => void;
};

export default function ProductImageUpload({ images, onChange, onUploadingChange }: ProductImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  // The file being uploaded now, shown from the computer (a blob: URL) until Cloudinary has it.
  const [pending, setPending] = useState<{ name: string; previewUrl: string; left: number } | null>(null);
  const full = images.length >= MAX_PRODUCT_IMAGES;

  const setBusy = (busy: boolean) => {
    setUploading(busy);
    onUploadingChange?.(busy);
  };

  // Several files can be chosen at once. They upload one after another (never in parallel: each needs
  // its own rate-limited signature), each with its own error, and only as many as still fit.
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (chosen.length === 0 || uploading || full) return;

    const room = MAX_PRODUCT_IMAGES - images.length;
    const files = chosen.slice(0, room);
    const problems: string[] =
      chosen.length > room ? [`Only ${room} more ${room === 1 ? "image fits" : "images fit"} (at most ${MAX_PRODUCT_IMAGES}); the others were skipped.`] : [];
    setErrors(problems);
    setBusy(true);
    for (const [index, file] of files.entries()) {
      const previewUrl = URL.createObjectURL(file);
      setPending({ name: file.name, previewUrl, left: files.length - index - 1 });
      try {
        const image = await uploadProductImage(file, { getSignature: getUploadSignature });
        onChange((current) => [...current, image].slice(0, MAX_PRODUCT_IMAGES));
      } catch (err) {
        // A 503 UPLOADS_NOT_CONFIGURED from the signature means Cloudinary isn't set up on the server.
        const message = err instanceof Error && !("code" in err) ? err.message : apiErrorMessage(err, "The image couldn't be uploaded.");
        problems.push(`${file.name}: ${message}`);
        setErrors([...problems]);
      } finally {
        URL.revokeObjectURL(previewUrl);
      }
    }
    setPending(null);
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <p className="block text-sm font-medium text-gray-700">Product Images</p>

      {!full && (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-disabled={uploading}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && !uploading) {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex min-h-36 flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center transition ${
            uploading ? "cursor-wait opacity-70" : "cursor-pointer hover:border-black hover:bg-gray-100"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => void handleFileChange(event)}
            className="hidden"
          />
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">
            <UploadCloud size={23} className="text-gray-700" />
          </div>
          <p className="text-sm font-semibold text-gray-800">{uploading ? "Uploading..." : "Click to upload images"}</p>
          <p className="mt-1 text-xs text-gray-600">
            JPG, PNG or WebP, up to 5 MB each · {images.length}/{MAX_PRODUCT_IMAGES} images
          </p>
        </div>
      )}

      {/* Announces each upload as it starts and finishes. */}
      <p role="status" className="sr-only">
        {pending ? `Uploading ${pending.name}${pending.left > 0 ? `, ${pending.left} more after it` : ""}` : ""}
      </p>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-sm text-red-700">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      {(images.length > 0 || pending) && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((image, index) => (
            <li key={image.publicId} className="relative overflow-hidden rounded-xl border border-gray-200">
              <div className="relative aspect-square w-full">
                <ProductPhoto src={image.url} alt={`Product image ${index + 1}`} sizes="(min-width: 640px) 25vw, 50vw" className="object-cover" />
              </div>
              {index === 0 && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">
                  <Star size={10} /> Main
                </span>
              )}
              <div className="absolute right-2 top-2 flex gap-1">
                {index > 0 && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => onChange((current) => [image, ...current.filter((img) => img.publicId !== image.publicId)])}
                    aria-label={`Make image ${index + 1} the main image`}
                    className="rounded-lg bg-white/90 p-1.5 text-gray-700 shadow-sm transition hover:bg-white disabled:opacity-40"
                  >
                    <Star size={14} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => onChange((current) => current.filter((img) => img.publicId !== image.publicId))}
                  aria-label={`Remove image ${index + 1}`}
                  className="rounded-lg bg-white/90 p-1.5 text-red-700 shadow-sm transition hover:bg-white disabled:opacity-40"
                >
                  <X size={14} />
                </button>
              </div>
            </li>
          ))}
          {pending && (
            <li className="relative overflow-hidden rounded-xl border border-dashed border-gray-300" aria-hidden="true">
              <div className="relative aspect-square w-full">
                <ProductPhoto src={pending.previewUrl} alt="" sizes="(min-width: 640px) 25vw, 50vw" className="object-cover opacity-60" />
              </div>
              <span className="absolute inset-x-2 bottom-2 rounded-full bg-black/70 px-2 py-1 text-center text-[10px] font-semibold text-white">
                Uploading…
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
