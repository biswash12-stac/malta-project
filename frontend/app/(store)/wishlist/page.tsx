"use client";

// The wishlist lives in this browser only (decision 2026-11-18; syncing it to the account is a
// possible future enhancement). It stores small product snapshots, so on opening this page each
// product is reloaded from GET /products/:slug: prices, names and stock shown here are current, and
// products that no longer exist are marked instead of being sold from a stale snapshot.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import { Heart, ShoppingCart, Trash2, ArrowRight, ShoppingBag, PackageSearch } from "lucide-react";

import { ApiError } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import {
  addToCart,
  getEmptyWishlistSnapshot,
  getWishlist,
  getWishlistSnapshot,
  saveWishlist,
  subscribeToShopStorage,
  toShopItem,
  type WishlistItem,
} from "@/lib/shop-storage";
import { getProduct } from "@/services/catalog.services";
import type { ProductDetail } from "@/types/product";

// "missing": the product was deleted or hidden. "unknown": it couldn't be checked (network).
type LiveState = { status: "ok"; product: ProductDetail } | { status: "missing" } | { status: "unknown" };

export default function WishlistPage() {
  const wishlist = useSyncExternalStore(subscribeToShopStorage, getWishlistSnapshot, getEmptyWishlistSnapshot);
  const [live, setLive] = useState<Record<string, LiveState>>({});
  const [message, setMessage] = useState("");

  const slugsKey = useMemo(() => wishlist.map((item) => item.slug).join("|"), [wishlist]);

  // Each product is checked once per visit: removing an item doesn't reload the others.
  const requested = useRef(new Set<string>());
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      // On leaving the page (or React's development remount): stop, and start fresh next time.
      controllerRef.current?.abort();
      controllerRef.current = null;
      requested.current.clear();
    },
    []
  );

  useEffect(() => {
    controllerRef.current ??= new AbortController();
    const controller = controllerRef.current;
    for (const item of getWishlist()) {
      if (requested.current.has(item.id)) continue;
      requested.current.add(item.id);
      getProduct(item.slug, controller.signal)
        .then((product) => setLive((current) => ({ ...current, [item.id]: { status: "ok", product } })))
        .catch((err: unknown) => {
          if (err instanceof Error && err.name === "AbortError") return;
          const missing = err instanceof ApiError && (err.status === 404 || err.status === 400);
          setLive((current) => ({ ...current, [item.id]: { status: missing ? "missing" : "unknown" } }));
        });
    }
    // No abort here: requests already sent stay useful when the list changes.
  }, [slugsKey]);

  const messageTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(messageTimer.current), []);
  const showMessage = (text: string) => {
    setMessage(text);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(""), 2500);
  };

  const removeFromWishlist = (id: string) => {
    saveWishlist(getWishlist().filter((item) => item.id !== id));
  };

  // Only products just confirmed by the API can go to the cart, with their current price.
  const handleAddToCart = (item: WishlistItem) => {
    const state = live[item.id];
    if (state?.status !== "ok") return;
    if (state.product.stock < 1) {
      showMessage(`${state.product.nameEn} is out of stock.`);
      return;
    }
    showMessage(
      addToCart(toShopItem(state.product), 1, { stock: state.product.stock }) ? `${state.product.nameEn} added to cart!` : "You already have all the available stock in your cart."
    );
  };

  return (
    <main className="min-h-screen bg-[#FBF7EF] text-[#1F1A14]">
      <section className="bg-[#1F1A14] px-5 py-14 text-white sm:px-8 sm:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#35C477]/15 text-[#35C477]">
            <Heart size={29} />
          </div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#35C477]">Your personal collection</p>
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
                My Wishlist
                <span className="text-[#35C477]">.</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-7 text-gray-400 sm:text-base">
                Keep your favorite products in one place and shop them whenever you like. Saved on this device only.
              </p>
              <p className="mt-2 text-sm text-gray-300">तपाईंका मनपर्ने सामानहरू एउटै ठाउँमा सुरक्षित राख्नुहोस्।</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-5 py-4">
              <p className="text-2xl font-bold">{wishlist.length}</p>
              <p className="mt-1 text-xs text-gray-400">Saved products</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        {wishlist.length > 0 ? (
          <>
            <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-2xl font-bold">Your Favorite Products</h2>
                <p className="mt-1 text-sm text-gray-600">
                  {wishlist.length} {wishlist.length === 1 ? "product" : "products"} saved in your wishlist.
                </p>
              </div>
              <Link
                href="/products"
                className="inline-flex items-center gap-2 text-sm font-semibold text-green-700 hover:underline"
              >
                Continue Shopping
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {wishlist.map((item) => {
                const state = live[item.id];
                const product = state?.status === "ok" ? state.product : null;
                const name = product?.nameEn ?? item.name;
                const image = product ? product.images[0]?.url : item.image;
                const outOfStock = product !== null && product.stock < 1;

                return (
                  <article
                    key={item.id}
                    className={`group overflow-hidden rounded-2xl border border-gray-100 bg-white transition duration-300 hover:-translate-y-1 hover:shadow-lg ${state?.status === "missing" ? "opacity-70" : ""}`}
                  >
                    <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-gray-100">
                      <Link href={`/products/${item.slug}`} className="flex h-full w-full items-center justify-center">
                        {image ? (
                          <ProductImage
                            src={image}
                            alt={name}
                            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <PackageSearch size={40} className="text-gray-600" aria-hidden="true" />
                        )}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeFromWishlist(item.id)}
                        aria-label={`Remove ${name} from wishlist`}
                        className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-red-700 shadow-md transition hover:bg-red-500 hover:text-white"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>

                    <div className="p-4">
                      {product && (
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-green-700">
                          {product.category.name}
                        </p>
                      )}
                      <Link href={`/products/${item.slug}`}>
                        <h3 className="line-clamp-1 text-base font-bold transition hover:text-green-800">{name}</h3>
                        <p className="mt-1 line-clamp-1 text-xs font-medium text-gray-600">
                          {product ? `${product.nameNp} · ${product.unit}` : item.unit}
                        </p>
                      </Link>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {product ? (
                          <>
                            <span className="text-lg font-bold text-green-700">
                              {formatPrice(product.offerPrice ?? product.price)}
                            </span>
                            {product.offerPrice !== null && (
                              <span className="text-xs text-gray-600 line-through">{formatPrice(product.price)}</span>
                            )}
                          </>
                        ) : state?.status === "missing" ? (
                          <span className="text-sm font-semibold text-red-700">No longer available</span>
                        ) : state?.status === "unknown" ? (
                          <span className="text-sm text-gray-600">Couldn&apos;t check the current price</span>
                        ) : (
                          <span className="text-sm text-gray-600">Checking price...</span>
                        )}
                      </div>

                      <div className="mt-5 grid grid-cols-[1fr_auto] gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddToCart(item)}
                          disabled={!product || outOfStock}
                          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1F1A14] px-3 text-xs font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-gray-300 sm:text-sm"
                        >
                          <ShoppingCart size={16} />
                          {outOfStock ? "Out of Stock" : "Add to Cart"}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromWishlist(item.id)}
                          aria-label={`Remove ${name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-500"
                        >
                          <Heart size={18} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm sm:py-20">
            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#EAF8EF] text-green-700">
              <Heart size={36} />
            </div>
            <h2 className="text-2xl font-bold">Your wishlist is empty</h2>
            <p className="mt-3 text-sm leading-7 text-gray-600">
              You haven&apos;t saved any products yet. Explore our collection and add your favorite items to your
              wishlist.
            </p>
            <p className="mt-2 text-sm text-gray-600">तपाईंले अहिलेसम्म कुनै सामान मनपर्ने सूचीमा राख्नुभएको छैन।</p>
            <Link
              href="/products"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-7 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              <ShoppingBag size={17} />
              Explore Products
              <ArrowRight size={16} />
            </Link>
          </div>
        )}
      </section>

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
