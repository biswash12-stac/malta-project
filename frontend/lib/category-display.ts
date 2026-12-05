// The monogram on a category card that has no product photo: the first letters of the first two
// words of the real category name ("Beer, Wine & Spirits" → "BW", "Tea" → "T"). Only the name is
// used, so it never suggests a product image the shop doesn't have.
export const categoryInitials = (name: string): string =>
  name
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join("");

// "12 products", "1 product", "No products yet", or null when the count couldn't be loaded.
export const productCountLabel = (count: number | null): string | null => {
  if (count === null) return null;
  if (count === 0) return "No products yet";
  return `${count} ${count === 1 ? "product" : "products"}`;
};

// The catalogue's ?category= (a slug, or a name from older links) against the loaded categories:
// "" means all products, a slug means that category, null means it doesn't exist. An unknown category
// shows "not found" rather than silently listing every product.
export const matchUrlCategory = (
  requested: string,
  categories: readonly { slug: string; name: string }[]
): string | null => {
  const wanted = requested.trim().toLowerCase();
  if (!wanted) return "";
  return categories.find((c) => c.slug === wanted || c.name.toLowerCase() === wanted)?.slug ?? null;
};
