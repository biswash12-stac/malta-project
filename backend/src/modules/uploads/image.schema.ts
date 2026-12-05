import { z } from "zod";
import { env } from "../../config/env.js";

// Where each kind of image lives in Cloudinary. A signature names a file in one folder, and each
// reference only accepts its own folder: a category can never point at a product's image, or the
// reverse, so changing one can never queue the other's file for deletion.
export const IMAGE_FOLDERS = { product: "products", category: "categories" } as const;
export type ImagePurpose = keyof typeof IMAGE_FOLDERS;

const IMAGE_EXTENSIONS = "jpe?g|png|webp";
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The url must be the canonical delivery url of exactly this file in our own account:
// /<cloud>/image/upload/[v<version>/]<publicId>.<allowed extension>, with nothing extra.
const isOwnImageUrl = (url: string, publicId: string) => {
  // Zod still runs this refine when the url field itself failed, so an unparseable url must not throw.
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  if (parsed.href !== url) return false;
  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    return false;
  }
  const cloud = escapeRegExp(env.CLOUDINARY_CLOUD_NAME);
  return new RegExp(
    `^/${cloud}/image/upload/(?:v\\d+/)?${escapeRegExp(publicId)}\\.(?:${IMAGE_EXTENSIONS})$`
  ).test(parsed.pathname);
};

// { url, publicId } of one uploaded image. The folder plus exactly one safe name: no dots, extra
// slashes or "..", so an id can never reach outside the folder (this id is what gets checked and
// deleted). Server-signed uploads are <folder>/<uuid>; older Cloudinary ids are letters, digits, "_", "-".
export const cloudinaryImageSchema = (purpose: ImagePurpose) => {
  const folder = IMAGE_FOLDERS[purpose];
  return (
    z
      .strictObject({
        url: z.url({ protocol: /^https$/, hostname: /^res\.cloudinary\.com$/ }),
        publicId: z
          .string()
          .regex(new RegExp(`^${folder}/[A-Za-z0-9_-]{1,240}$`), "Invalid image id"),
      })
      // Only images in our own account and this folder, so nothing can point at someone else's files.
      .refine(
        ({ url, publicId }) => isOwnImageUrl(url, publicId),
        "Image must be one uploaded to this store"
      )
  );
};

// POST /admin/uploads/signature: an optional { purpose }; no body means a product image, as before.
export const uploadSignatureBodySchema = z.preprocess(
  (body) => body ?? {},
  z.strictObject({ purpose: z.enum(["product", "category"]).default("product") })
);
