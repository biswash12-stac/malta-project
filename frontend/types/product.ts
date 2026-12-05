// Product shapes from backend/API.md → Products (backend/src/modules/products/product.service.ts).
// Money is integer euro cents. IDs are 24-character hex strings.

export type CategoryRef = { _id: string; name: string; slug: string };

// GET /products (list) and GET /products/:slug (detail, with description).
export type Product = {
  _id: string;
  nameEn: string;
  nameNp: string;
  slug: string;
  price: number; // regular price, cents
  offerPrice: number | null; // lower price charged while set, cents
  priorLowestPrice: number | null; // lowest price of the last 30 days (EU Omnibus), cents
  unit: string; // free text, e.g. "1 kg"
  stock: number;
  category: CategoryRef;
  shopRating: number | null; // 1–5, set by the admin; there are no customer reviews
  isFeatured: boolean;
  images: { url: string }[];
};

export type ProductDetail = Product & { description: string };

// GET /admin/products and /admin/products/:id: includes hidden products and the image ids.
export type ProductImage = { url: string; publicId: string };

export type AdminProduct = Omit<Product, "images" | "category"> & {
  images: ProductImage[];
  description: string;
  isActive: boolean;
  sku?: string; // optional shop identifier, upper-case; admin-only
  costPrice?: number | null; // purchase cost per unit in cents, admin-only; null when unknown
  deletedAt?: string | null; // set when archived: out of the admin list and the shop
  createdAt: string;
  updatedAt: string;
  category: CategoryRef & { isActive: boolean };
};

// POST /products and PATCH /products/:id (any subset). Strict on the backend.
export type ProductWriteInput = {
  nameEn: string; // 1–150; the slug is set from it once, on create
  nameNp: string; // 1–150
  price: number; // cents, > 0
  offerPrice?: number | null; // cents, below the lowest price of the last 30 days
  costPrice?: number | null; // purchase cost per unit in cents, admin-only; null = unknown
  unit: string; // 1–50
  stock: number; // ≥ 0
  category: string; // ObjectId
  description?: string; // ≤ 5000
  images?: ProductImage[]; // ≤ 10, each uploaded to this store's Cloudinary
  shopRating?: number | null; // 1–5
  isFeatured?: boolean;
  isActive?: boolean;
  sku?: string | null; // 1–64 of A–Z, 0–9, ".", "_", "-"; unique; null clears it
  // PATCH only, required with stock: the stock the form was loaded with (409 STOCK_CHANGED if it moved).
  expectedStock?: number;
  // PATCH only, with stock: an optional note (1–200 characters) for the stock history.
  stockReason?: string;
};

// GET /admin/products/:id/stock-history: one admin stock change, newest first.
export type StockAdjustment = {
  _id: string;
  before: number;
  after: number;
  change: number;
  reason: string | null;
  by: { _id: string; username: string } | null;
  createdAt: string;
};

// POST /admin/uploads/signature.
export type UploadSignature = {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  publicId: string;
  overwrite: boolean;
  allowedFormats: string;
  allowedMimeTypes: string[];
  maxFileBytes: number;
  signature: string;
};

export type ProductListQuery = {
  page?: number;
  limit?: number; // at most 50
  q?: string;
  category?: string; // a category slug
  featured?: boolean;
  onSale?: boolean; // only products with an offer (offerPrice set)
};
