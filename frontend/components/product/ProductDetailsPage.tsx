"use client";

// Product detail, from GET /products/:slug. The route segment is still called [id], but it holds the
// product's slug (backend/API.md: products are looked up by slug, never by numeric id).

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Heart,
  Minus,
  Plus,
  ShoppingCart,
  Star,
  Truck,
  ShieldCheck,
  RotateCcw,
  Package,
  PackageSearch,
  RefreshCw,
} from "lucide-react";

import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import {
  addToCart,
  getEmptyWishlistSnapshot,
  getWishlistSnapshot,
  MAX_ITEM_QUANTITY,
  subscribeToShopStorage,
  toggleWishlist,
  toShopItem,
} from "@/lib/shop-storage";
import { getProduct, listProducts } from "@/services/catalog.services";
import type { Product, ProductDetail } from "@/types/product";

// Shown as a level, not a number, until the client decides on stock visibility (decision Q7).
const LOW_STOCK = 5;

type LoadState =
  | { status: "loading" }
  | { status: "ready"; product: ProductDetail }
  | { status: "not-found" }
  | { status: "error"; message: string };

// The server's data for this product (app/(store)/products/[id]/page.tsx), so the first HTML already
// holds it and the browser doesn't fetch it again. Absent when the server couldn't reach the API.
type InitialData = { product: ProductDetail; related: Product[] };

export default function ProductDetailsPage({ initial }: { initial?: InitialData } = {}) {
  const params = useParams<{ id: string }>();
  // A new key per product resets the quantity and everything else when the slug changes.
  return <ProductDetails key={params.id} slug={params.id} initial={initial?.product.slug === params.id ? initial : undefined} />;
}

function ProductDetails({ slug, initial }: { slug: string; initial?: InitialData }) {
  // Each load is tagged with its attempt number; a newer attempt shows as loading until it lands.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; state: LoadState } | null>(
    initial ? { attempt: 0, state: { status: "ready", product: initial.product } } : null
  );
  const [related, setRelated] = useState<Product[]>(initial?.related ?? []);
  // Server data covers the first load only; a retry (attempt > 0) always fetches.
  const hasInitial = useRef(Boolean(initial));
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");

  const wishlist = useSyncExternalStore(subscribeToShopStorage, getWishlistSnapshot, getEmptyWishlistSnapshot);
  const state: LoadState = loaded?.attempt === attempt ? loaded.state : { status: "loading" };
  const setReloadKey = (next: (key: number) => number) => setAttempt(next);

  useEffect(() => {
    if (attempt === 0 && hasInitial.current) return;
    const controller = new AbortController();
    let found = false;
    getProduct(slug, controller.signal)
      .then((product) => {
        found = true;
        setLoaded({ attempt, state: { status: "ready", product } });
        return listProducts({ category: product.category.slug, limit: 5 }, controller.signal).then((result) =>
          setRelated(result.items.filter((item) => item._id !== product._id).slice(0, 4))
        );
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        if (found) return; // only the related products failed: keep the page
        setLoaded({
          attempt,
          state:
            err instanceof ApiError && (err.status === 404 || err.status === 400)
              ? { status: "not-found" }
              : { status: "error", message: apiErrorMessage(err, "We couldn't load this product.") },
        });
      });
    return () => controller.abort();
  }, [slug, attempt]);

  const messageTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(messageTimer.current), []);
  const showMessage = (text: string) => {
    setMessage(text);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(""), 2500);
  };

  if (state.status === "loading") {
    return (
      <main className="min-h-screen bg-[#FBF7EF]" aria-busy="true">
        {/* Same boxes and spacing as the loaded page (breadcrumb bar, "Continue Shopping", framed
            image), so nothing moves when the product arrives (Lighthouse CLS). */}
        <section className="border-b border-gray-100 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-5 sm:px-8">
            <div className="h-4 w-56 animate-pulse rounded bg-gray-100 sm:h-5" />
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
          <div className="mb-8 h-5 w-40 animate-pulse rounded bg-gray-100" />
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="rounded-3xl border border-gray-100 bg-white p-4 sm:p-8">
              <div className="aspect-square animate-pulse rounded-2xl bg-gray-100" />
            </div>
            <div className="space-y-5">
              <div className="h-4 w-1/4 animate-pulse rounded bg-gray-100" />
              <div className="h-8 w-2/3 animate-pulse rounded bg-gray-100" />
              <div className="h-10 w-1/3 animate-pulse rounded bg-gray-100" />
              <div className="h-24 animate-pulse rounded bg-gray-100" />
            </div>
          </div>
        </section>
        <span className="sr-only">Loading product...</span>
      </main>
    );
  }

  if (state.status === "not-found" || state.status === "error") {
    const notFound = state.status === "not-found";
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#FBF7EF] px-5">
        <div className="max-w-md text-center" role={notFound ? undefined : "alert"}>
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gray-100 text-gray-600">
            <Package size={36} />
          </div>
          <h1 className="text-2xl font-bold text-[#1F1A14]">
            {notFound ? "Product Not Found" : "Product couldn't load"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-gray-600">
            {notFound ? "Sorry, we couldn't find the product you're looking for." : state.message}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {!notFound && (
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3 text-sm font-semibold text-gray-700 transition hover:border-green-700"
              >
                <RefreshCw size={16} /> Try Again
              </button>
            )}
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              <ArrowLeft size={17} />
              Back to Shop
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { product } = state;
  const image = product.images[0]?.url;
  const isWishlisted = wishlist.some((item) => item.id === product._id);
  const maxQuantity = Math.max(0, Math.min(product.stock, MAX_ITEM_QUANTITY));
  const outOfStock = maxQuantity < 1;
const discount =
  product.offerPrice !== null && product.price > 0
    ? Math.round((1 - product.offerPrice / product.price) * 100)
    : 0;

  const handleAddToCart = () => {
    if (outOfStock) return;
    if (!addToCart(toShopItem(product), Math.min(quantity, maxQuantity), { stock: product.stock })) {
      showMessage("You already have all the available stock in your cart.");
      return;
    }
    showMessage(`${product.nameEn} added to cart!`);
  };

  const handleToggleWishlist = () => {
    showMessage(toggleWishlist(toShopItem(product)) ? "Added to wishlist!" : "Removed from wishlist.");
  };

  return (
    <main className="min-h-screen bg-[#FBF7EF] text-[#1F1A14]">
      <section className="border-b border-gray-100 bg-white">
        <div className="mx-auto max-w-7xl px-5 py-5 sm:px-8">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-gray-600 sm:text-sm">
            <Link href="/" className="transition hover:text-green-800">
              Home
            </Link>
            <span>/</span>
            <Link href="/products" className="transition hover:text-green-800">
              Shop
            </Link>
            <span>/</span>
            <Link
              href={`/products?category=${product.category.slug}`}
              className="text-gray-700 transition hover:text-green-800"
            >
              {product.category.name}
            </Link>
            <span>/</span>
            <span className="font-medium text-[#1F1A14]">{product.nameEn}</span>
          </nav>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <Link
          href="/products"
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-gray-600 transition hover:text-green-800"
        >
          <ArrowLeft size={17} />
          Continue Shopping
        </Link>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <div className="relative overflow-hidden rounded-3xl border border-gray-100 bg-white p-4 sm:p-8">
              {discount > 0 && (
                <span className="absolute right-7 top-7 z-10 rounded-full bg-[#F2A900] px-3 py-2 text-xs font-bold text-[#1F1A14]">
                  {discount}% OFF
                </span>
              )}
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gray-50">
                {image ? (
                  <ProductImage
                    src={image}
                    alt={product.nameEn}
                    sizes="(min-width: 1024px) 560px, calc(100vw - 64px)"
                    eager
                    className="object-cover transition duration-500 hover:scale-105"
                  />
                ) : (
                  <PackageSearch size={64} className="text-gray-300" aria-label="No product image available" />
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-green-700">{product.category.name}</p>

            <h1 className="text-3xl font-bold tracking-tight text-[#1F1A14] sm:text-4xl">{product.nameEn}</h1>
            <p className="mt-2 text-sm font-medium text-gray-600">
              {product.nameNp} · {product.unit}
            </p>

            {product.shopRating !== null && (
              <div className="mt-5 flex items-center gap-1 text-amber-700">
                <Star size={17} fill="currentColor" />
                <span className="font-bold text-[#1F1A14]">{product.shopRating}</span>
                <span className="text-sm text-gray-600">shop rating out of 5</span>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <span className="text-3xl font-bold text-[#1F1A14]">
                {formatPrice(product.offerPrice ?? product.price)}
              </span>
              {product.offerPrice !== null && (
                <>
                  <span className="text-lg text-gray-600 line-through">{formatPrice(product.price)}</span>
                  <span className="rounded-lg bg-green-50 px-3 py-1.5 text-xs font-bold text-green-700">
                    Save {formatPrice(product.price - product.offerPrice)}
                  </span>
                </>
              )}
            </div>
            {product.offerPrice !== null && product.priorLowestPrice !== null && (
              <p className="mt-2 text-xs text-gray-600">
                Lowest price in the last 30 days: {formatPrice(product.priorLowestPrice)}
              </p>
            )}

            {product.description && (
              <div className="mt-8 border-t border-gray-200 pt-7">
                <h2 className="mb-3 text-sm font-bold text-[#1F1A14]">Product Description</h2>
                <p className="whitespace-pre-line text-sm leading-7 text-gray-600">{product.description}</p>
              </div>
            )}

            <div
              className={`mt-7 flex items-center gap-2 text-sm font-medium ${outOfStock ? "text-red-700" : "text-green-700"}`}
            >
              <Check size={18} />
              {outOfStock ? "Out of stock" : product.stock <= LOW_STOCK ? "Only a few left" : "In stock"}
            </div>

            {!outOfStock && (
              <div className="mt-8">
                <p className="mb-3 text-sm font-semibold text-[#1F1A14]">Quantity</p>
                <div className="flex h-12 w-fit items-center overflow-hidden rounded-xl border border-gray-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-full w-12 items-center justify-center text-gray-600 transition hover:bg-gray-100 disabled:opacity-40"
                  >
                    <Minus size={17} />
                  </button>
                  <span className="flex h-full min-w-12 items-center justify-center border-x border-gray-200 px-3 text-sm font-bold">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                    disabled={quantity >= maxQuantity}
                    aria-label="Increase quantity"
                    className="flex h-full w-12 items-center justify-center text-gray-600 transition hover:bg-gray-100 disabled:opacity-40"
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={outOfStock}
                className="flex flex-1 items-center justify-center gap-3 rounded-xl bg-green-700 px-6 py-4 text-sm font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                <ShoppingCart size={19} />
                {outOfStock ? "Out of Stock" : "Add to Cart"}
              </button>

              <button
                type="button"
                onClick={handleToggleWishlist}
                aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                aria-pressed={isWishlisted}
                className={`flex h-14 items-center justify-center gap-2 rounded-xl border px-6 text-sm font-semibold transition ${
                  isWishlisted
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-gray-200 bg-white text-gray-600 hover:border-red-200 hover:text-red-500"
                }`}
              >
                <Heart size={19} fill={isWishlisted ? "currentColor" : "none"} />
                {isWishlisted ? "Wishlisted" : "Wishlist"}
              </button>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-5 border-t border-gray-200 pt-7 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <Truck className="shrink-0 text-green-700" size={21} />
                <div>
                  <p className="text-xs font-bold text-[#1F1A14]">Delivery</p>
                  <p className="mt-1 text-[11px] text-gray-600">Across Malta. Free from €30, €5 below.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="shrink-0 text-green-700" size={21} />
                <div>
                  <p className="text-xs font-bold text-[#1F1A14]">Payment</p>
                  <p className="mt-1 text-[11px] text-gray-600">Cash on delivery</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <RotateCcw className="shrink-0 text-green-700" size={21} />
                <div>
                  <p className="text-xs font-bold text-[#1F1A14]">Minimum order</p>
                  <p className="mt-1 text-[11px] text-gray-600">€20 per order</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="border-t border-gray-100 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
            <div className="mb-8 flex items-end justify-between gap-4">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-green-700">You may also like</p>
                <h2 className="text-2xl font-bold text-[#1F1A14] sm:text-3xl">Related Products</h2>
              </div>
              <Link
                href={`/products?category=${product.category.slug}`}
                className="text-sm font-semibold text-green-700 transition hover:text-[#1F1A14]"
              >
                View all
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
              {related.map((item) => (
                <Link
                  key={item._id}
                  href={`/products/${item.slug}`}
                  className="group overflow-hidden rounded-2xl border border-gray-100 bg-white transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-gray-50">
                    {item.images[0]?.url ? (
                      <ProductImage
                        src={item.images[0].url}
                        alt={item.nameEn}
                        sizes="(min-width: 1024px) 25vw, 50vw"
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <PackageSearch size={36} className="text-gray-300" aria-hidden="true" />
                    )}
                  </div>
                  <div className="p-3 sm:p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-green-700">
                      {item.category.name}
                    </p>
                    <h3 className="mt-2 line-clamp-2 min-h-10 text-sm font-semibold text-[#1F1A14] transition group-hover:text-green-800">
                      {item.nameEn}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-gray-600">{item.nameNp}</p>
                    <span className="mt-3 block text-sm font-bold text-[#1F1A14]">
                      {formatPrice(item.offerPrice ?? item.price)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {message && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-40px)] items-center gap-3 rounded-xl bg-[#1F1A14] px-5 py-4 text-sm font-medium text-white shadow-xl"
        >
          <ShoppingCart size={18} className="shrink-0 text-[#35C477]" />
          {message}
        </div>
      )}
    </main>
  );
}
