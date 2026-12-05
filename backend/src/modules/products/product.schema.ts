import { z } from "zod";
import { objectIdSchema, paginationQuerySchema } from "../../utils/common.schema.js";
import { slugify } from "../../utils/slugify.js";
import { cloudinaryImageSchema } from "../uploads/image.schema.js";

const priceInCents = z.number().int().positive();

// Product images live in the products/ folder of our own Cloudinary account (uploads/image.schema.ts).
const productImageSchema = cloudinaryImageSchema("product");

// An optional shop identifier (stock keeping unit). Stored trimmed and upper-case, so "ab-12" and
// "AB-12" are the same SKU; letters, digits, ".", "_" and "-", starting with a letter or digit.
export const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._-]{0,63}$/;
const sku = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    SKU_PATTERN,
    "Use 1–64 letters, digits, dots, dashes or underscores, starting with a letter or digit"
  );

const productFields = {
  nameEn: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .refine((value) => slugify(value) !== "", "Must contain a letter or number"),
  nameNp: z.string().trim().min(1).max(150),
  price: priceInCents,
  unit: z.string().trim().min(1).max(50),
  stock: z.number().int().nonnegative(),
  category: objectIdSchema,
  description: z.string().trim().max(5000).optional(),
  offerPrice: priceInCents.nullable().optional(),
  // Admin-only purchase cost per unit, in cents; null clears it (unknown, never zero).
  costPrice: priceInCents.nullable().optional(),
  images: z.array(productImageSchema).max(10).optional(),
  shopRating: z.number().min(1).max(5).nullable().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  // null clears it (on edit); a product without a SKU is valid.
  sku: sku.nullable().optional(),
};

const offerIsBelowPrice = ({
  price,
  offerPrice,
}: {
  price?: number | undefined;
  offerPrice?: number | null | undefined;
}) => price === undefined || offerPrice === undefined || offerPrice === null || offerPrice < price;

const offerPriceError = {
  message: "Offer price must be lower than the price",
  path: ["offerPrice"],
};

export const createProductSchema = z
  .strictObject(productFields)
  .refine(offerIsBelowPrice, offerPriceError);

// When only one price is sent, the model checks it against the stored price on save.
// A stock change must say which stock it was based on (expectedStock, the value the form loaded):
// orders change stock meanwhile, and a stale absolute value would silently undo them.
export const updateProductSchema = z
  .strictObject({
    ...productFields,
    expectedStock: z.number().int().nonnegative(),
    // Optional note for the stock history (GET /admin/products/:id/stock-history), e.g. "Delivery".
    stockReason: z.string().trim().min(1).max(200),
  })
  .partial()
  .refine(offerIsBelowPrice, offerPriceError)
  .refine((body) => body.stock === undefined || body.expectedStock !== undefined, {
    message:
      "Send the stock the form was loaded with, so a change made meanwhile isn't overwritten",
    path: ["expectedStock"],
  })
  .refine((body) => body.expectedStock === undefined || body.stock !== undefined, {
    message: "expectedStock is only used together with stock",
    path: ["expectedStock"],
  })
  .refine((body) => body.stockReason === undefined || body.stock !== undefined, {
    message: "stockReason is only used together with stock",
    path: ["stockReason"],
  })
  .refine((body) => Object.keys(body).length > 0, "Send at least one field to update");

const slug = z.string().trim().toLowerCase().min(1).max(200);
const search = z.string().trim().min(1).max(100);

export const productSlugParamSchema = z.object({ slug });

export const publicProductQuerySchema = paginationQuerySchema.extend({
  q: search.optional(),
  category: slug.optional(),
  featured: z
    .literal("true")
    .transform(() => true)
    .optional(),
  // Only products with a live offer (an offerPrice, which is always below the 30-day lowest price).
  onSale: z
    .literal("true")
    .transform(() => true)
    .optional(),
});

// Low stock: 1 to LOW_STOCK_MAX units left (0 is "out").
export const LOW_STOCK_MAX = 5;
export const ADMIN_PRODUCT_SORTS = [
  "newest",
  "oldest",
  "name-asc",
  "name-desc",
  "price-asc",
  "price-desc",
  "stock-asc",
  "stock-desc",
] as const;

export const adminProductQuerySchema = paginationQuerySchema.extend({
  q: search.optional(),
  category: objectIdSchema.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  stockStatus: z.enum(["low", "out"]).optional(),
  sort: z.enum(ADMIN_PRODUCT_SORTS).optional(),
  // true lists only archived products; without it the admin list leaves them out.
  archived: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

// DELETE /admin/products/:id: the admin types the product's exact English name. Strict, so no bulk or
// extra options can be passed.
export const deleteProductSchema = z.strictObject({ confirmName: z.string().min(1).max(150) });

// GET /products/sitemap takes no parameters.
export const sitemapQuerySchema = z.strictObject({});

export type PublicProductQuery = z.infer<typeof publicProductQuerySchema>;
export type AdminProductQuery = z.infer<typeof adminProductQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
