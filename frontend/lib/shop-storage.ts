// Cart and wishlist, kept in this browser only (backend/API.md: there is no server-side cart).
// Items are small snapshots of a product for display. Their prices are NOT authoritative: checkout
// sends { productId, qty, price }, where price is only the shown price the backend compares (a change is
// a 409 PRICES_CHANGED for the customer to confirm); the backend prices the order (`order.service.ts`).
// Every read re-validates what's stored, so carts from the old demo (numeric ids) are dropped.

export type ShopItem = {
  id: string; // the product's _id
  slug: string; // for /products/<slug>
  name: string;
  unit: string;
  price: number; // cents, as shown; sent at checkout for comparison only, never charged
  image: string; // "" when the product has no image
};

export type CartItem = ShopItem & { quantity: number };
export type WishlistItem = ShopItem;

// The backend accepts 1–99 per item and at most 50 items per order (order.schema.ts).
export const MAX_ITEM_QUANTITY = 99;
export const MAX_CART_ITEMS = 50;

const CART_KEY = "malta-cart";
const WISHLIST_KEY = "malta-wishlist";
const CART_EVENT = "malta-cart-updated";
const WISHLIST_EVENT = "malta-wishlist-updated";

const OBJECT_ID = /^[0-9a-f]{24}$/;

const isShopItem = (value: unknown): value is ShopItem => {
  if (value === null || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    OBJECT_ID.test(item.id) &&
    typeof item.slug === "string" &&
    typeof item.name === "string" &&
    typeof item.unit === "string" &&
    typeof item.price === "number" &&
    Number.isInteger(item.price) &&
    typeof item.image === "string"
  );
};

const isCartItem = (value: unknown): value is CartItem =>
  isShopItem(value) &&
  Number.isInteger((value as CartItem).quantity) &&
  (value as CartItem).quantity >= 1 &&
  (value as CartItem).quantity <= MAX_ITEM_QUANTITY;

const pickShopItem = ({ id, slug, name, unit, price, image }: ShopItem): ShopItem => ({
  id,
  slug,
  name,
  unit,
  price,
  image,
});

const readRaw = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
};

const parseList = <T>(raw: string, isValid: (value: unknown) => value is T): T[] => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValid) : [];
  } catch {
    return [];
  }
};

const write = (key: string, event: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return false;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(event));
  return true;
};

const clampQuantity = (quantity: number) => Math.min(MAX_ITEM_QUANTITY, Math.max(0, Math.floor(quantity)));

// ---- Cart ----

export function getCart(): CartItem[] {
  return parseList(readRaw(CART_KEY), isCartItem);
}

export function saveCart(cart: CartItem[]): boolean {
  return write(
    CART_KEY,
    CART_EVENT,
    cart.filter(isCartItem).map((item) => ({ ...pickShopItem(item), quantity: item.quantity }))
  );
}

export function getCartCount(): number {
  return getCart().reduce((total, item) => total + item.quantity, 0);
}

// Returns false if nothing could be added: out of stock, the cart is full, or storage failed.
// Adding again refreshes the stored snapshot (price, name, image) from the product just shown, and
// with a known stock the total quantity never goes above it.
export function addToCart(item: ShopItem, quantity = 1, { stock }: { stock?: number } = {}): boolean {
  const limit = (value: number) => (stock === undefined ? clampQuantity(value) : Math.min(clampQuantity(value), stock));
  const cart = getCart();
  const index = cart.findIndex((entry) => entry.id === item.id);
  if (index >= 0) {
    const next = limit(cart[index].quantity + quantity);
    if (next < 1) return false;
    cart[index] = { ...pickShopItem(item), quantity: next };
    return saveCart(cart);
  }
  if (cart.length >= MAX_CART_ITEMS) return false;
  const added = limit(quantity);
  if (added < 1) return false;
  return saveCart([...cart, { ...pickShopItem(item), quantity: added }]);
}

// 0 removes the item.
export function setCartQuantity(id: string, quantity: number): boolean {
  const next = clampQuantity(quantity);
  const cart = getCart();
  return saveCart(
    next < 1
      ? cart.filter((item) => item.id !== id)
      : cart.map((item) => (item.id === id ? { ...item, quantity: next } : item))
  );
}

export function clearCart(): boolean {
  return saveCart([]);
}

// ---- Wishlist ----

export function getWishlist(): WishlistItem[] {
  return parseList(readRaw(WISHLIST_KEY), isShopItem);
}

export function saveWishlist(wishlist: WishlistItem[]): boolean {
  return write(WISHLIST_KEY, WISHLIST_EVENT, wishlist.filter(isShopItem).map(pickShopItem));
}

export function isInWishlist(id: string): boolean {
  return getWishlist().some((item) => item.id === id);
}

// Returns true when the product is now in the wishlist.
export function toggleWishlist(item: ShopItem): boolean {
  const wishlist = getWishlist();
  if (wishlist.some((entry) => entry.id === item.id)) {
    saveWishlist(wishlist.filter((entry) => entry.id !== item.id));
    return false;
  }
  saveWishlist([...wishlist, pickShopItem(item)]);
  return true;
}

// ---- Subscriptions for useSyncExternalStore ----

export function subscribeToShopStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CART_EVENT, callback);
  window.addEventListener(WISHLIST_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CART_EVENT, callback);
    window.removeEventListener(WISHLIST_EVENT, callback);
  };
}

// Snapshots must return the same array while storage is unchanged.
const EMPTY_CART: CartItem[] = [];
const EMPTY_WISHLIST: WishlistItem[] = [];
let cartCache: { raw: string; value: CartItem[] } = { raw: "", value: EMPTY_CART };
let wishlistCache: { raw: string; value: WishlistItem[] } = { raw: "", value: EMPTY_WISHLIST };

export function getCartSnapshot(): CartItem[] {
  const raw = readRaw(CART_KEY);
  if (raw !== cartCache.raw) cartCache = { raw, value: parseList(raw, isCartItem) };
  return cartCache.value;
}

export function getWishlistSnapshot(): WishlistItem[] {
  const raw = readRaw(WISHLIST_KEY);
  if (raw !== wishlistCache.raw) wishlistCache = { raw, value: parseList(raw, isShopItem) };
  return wishlistCache.value;
}

export function getEmptyCartSnapshot(): CartItem[] {
  return EMPTY_CART;
}

export function getEmptyWishlistSnapshot(): WishlistItem[] {
  return EMPTY_WISHLIST;
}

// Turns an API product into what the cart and wishlist keep.
export function toShopItem(product: {
  _id: string;
  slug: string;
  nameEn: string;
  unit: string;
  price: number;
  offerPrice: number | null;
  images: { url: string }[];
}): ShopItem {
  return {
    id: product._id,
    slug: product.slug,
    name: product.nameEn,
    unit: product.unit,
    price: product.offerPrice ?? product.price,
    image: product.images[0]?.url ?? "",
  };
}
