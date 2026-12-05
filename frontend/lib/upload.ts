// Signed direct upload of one product image (backend/API.md → Image uploads):
// 1. ask the backend for a signature; 2. check the file against its limits;
// 3. POST the file straight to Cloudinary; 4. return { url, publicId } for the product's images.
// The backend checks each new image again when the product is saved, and deletes uploads that no
// product uses after about 24 hours, so save the product soon after uploading.
import type { ProductImage, UploadSignature } from "@/types/product";

type Deps = {
  getSignature: () => Promise<UploadSignature>;
  fetchImpl?: typeof fetch;
};

const describeTypes = (mimeTypes: string[]) =>
  mimeTypes
    .map((type) => ({ "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" })[type] ?? type)
    .join(", ")
    .replace(/, ([^,]*)$/, " or $1");

const MB = 1024 * 1024;
const describeSize = (bytes: number) =>
  bytes >= MB ? `${Number((bytes / MB).toFixed(1))} MB` : `${Math.max(1, Math.floor(bytes / 1024))} KB`;

// The backend's documented limits (backend/API.md → Image uploads). Checked before asking for a
// signature, so an obviously wrong file costs no request (signatures are rate-limited). The signature's
// own limits are checked again afterwards and stay the authority; the backend re-checks the stored file.
export const UPLOAD_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const UPLOAD_MAX_BYTES = 5 * MB;

export const checkImageFile = (file: File, mimeTypes = UPLOAD_MIME_TYPES, maxBytes = UPLOAD_MAX_BYTES) => {
  if (file.size === 0) throw new Error("This file is empty. Please choose another image.");
  if (!mimeTypes.includes(file.type)) {
    throw new Error(`Please choose a ${describeTypes(mimeTypes)} image.`);
  }
  if (file.size > maxBytes) throw new Error(`The image must be at most ${describeSize(maxBytes)}.`);
};

export const uploadProductImage = async (file: File, { getSignature, fetchImpl = fetch }: Deps): Promise<ProductImage> => {
  checkImageFile(file);
  const signature = await getSignature();
  checkImageFile(file, signature.allowedMimeTypes, signature.maxFileBytes);

  // The file goes only to Cloudinary's upload API, whatever the signature says.
  let uploadUrl: URL;
  try {
    uploadUrl = new URL(signature.uploadUrl);
  } catch {
    throw new Error("The upload address from the server isn't valid.");
  }
  if (uploadUrl.protocol !== "https:" || uploadUrl.hostname !== "api.cloudinary.com") {
    throw new Error("The upload address from the server isn't Cloudinary's.");
  }

  const form = new FormData();
  form.set("file", file);
  form.set("api_key", signature.apiKey);
  form.set("timestamp", String(signature.timestamp));
  form.set("public_id", signature.publicId);
  form.set("overwrite", "false");
  form.set("allowed_formats", signature.allowedFormats);
  form.set("signature", signature.signature);

  let response: Response;
  try {
    // No cookies: Cloudinary is another site, and the signature is what authorises the upload.
    response = await fetchImpl(uploadUrl.toString(), { method: "POST", body: form, credentials: "omit" });
  } catch {
    throw new Error("The image couldn't be uploaded. Check your connection and try again.");
  }

  const body = (await response.json().catch(() => null)) as
    | { secure_url?: string; public_id?: string; error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new Error(body?.error?.message ?? "Cloudinary refused the image.");
  }
  if (typeof body?.secure_url !== "string" || body.public_id !== signature.publicId) {
    throw new Error("Cloudinary sent an unexpected answer. Please try again.");
  }
  return { url: body.secure_url, publicId: body.public_id };
};
