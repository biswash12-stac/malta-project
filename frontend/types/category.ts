// Category shapes from backend/API.md → Categories. Categories have no Nepali name (decision Q5).

// An uploaded category image (Cloudinary, categories/ folder).
export type CategoryImage = { url: string; publicId: string };

// GET /categories: active categories only, sorted by name. image (url only) when the category has one.
export type Category = { _id: string; name: string; slug: string; image?: { url: string } };

// GET /admin/categories.
export type AdminCategory = Omit<Category, "image"> & { isActive: boolean; image?: CategoryImage };
