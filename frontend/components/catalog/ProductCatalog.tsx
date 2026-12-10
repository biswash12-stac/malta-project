"use client";

// The store catalogue, shared by /products and /categories (which used to be a near copy).
// Data comes from GET /products and GET /categories (backend/API.md). Search, the category filter
// and pagination run on the server. The backend has no sort or price filter yet, so those controls
// are hidden until it does (decision Q1, 2026-11-18).

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import { useSearchParams } from "next/navigation";
import {
  Heart,
  ShoppingCart,
  SlidersHorizontal,
  X,
  Star,
  PackageSearch,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

import { apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import { CATALOG_PAGE_SIZE } from "@/lib/catalog-page";
import { pageWindow } from "@/lib/pagination";
import {
  addToCart,
  getCartCount,
  getEmptyWishlistSnapshot,
  getWishlistSnapshot,
  subscribeToShopStorage,
  toggleWishlist,
  toShopItem,
} from "@/lib/shop-storage";
import { listCategories, listProducts } from "@/services/catalog.services";
import type { Pagination } from "@/types/api";
import { matchUrlCategory } from "@/lib/category-display";
import type { Category } from "@/types/category";
import type { Product } from "@/types/product";

// 12 fills whole rows at 2, 3 and 4 columns, and the first page reaches about the height of the category panel.
const ITEMS_PER_PAGE = CATALOG_PAGE_SIZE;
const SEARCH_DELAY_MS = 300;
const ALL = "";

// The results section's id.
const CATALOG_RESULTS_ID = "catalog-results";

// The server's first page (app/(store)/products/page.tsx): the categories and the products for the
// category in the URL (or all), so the first HTML holds names, prices and links.
type CatalogInitial = { categories: Category[]; categorySlug: string; products: Product[]; pagination: Pagination };

export default function ProductCatalog({ initial }: { initial?: CatalogInitial } = {}) {
  const pageRef = useRef<HTMLElement>(null);
  const searchParams = useSearchParams();

  // ?category=<slug>, or ?name=<category name> from the home page's category tiles.
  const requestedCategory = searchParams.get("category") ?? searchParams.get("name") ?? "";

  const [categories, setCategories] = useState<Category[]>(initial?.categories ?? []);
  const [categoriesSettled, setCategoriesSettled] = useState(Boolean(initial));
  // The last finished request, tagged with what it asked for: while the current request's key differs,
  // the page is loading (no setState inside the effect body).
  const [result, setResult] = useState<{
    key: string;
    products: Product[];
    pagination: Pagination | null;
    error: string;
  } | null>(
    initial
      ? { key: `1||${initial.categorySlug}|0`, products: initial.products, pagination: initial.pagination, error: "" }
      : null
  );
  const [reloadKey, setReloadKey] = useState(0);
  // The request the server already answered: the first products request is skipped only when it asks for
  // exactly that (page 1, no search, same category, no reload). Any other request fetches as before.
  const initialKey = useRef(initial ? `1||${initial.categorySlug}|0` : null);
  const hasInitialCategories = useRef(Boolean(initial));

  // ?search= comes from the navbar's search box.
  const urlSearch = searchParams.get("search") ?? "";
  const [search, setSearch] = useState(urlSearch);
  const [query, setQuery] = useState(urlSearch.trim()); // `search`, applied after a short pause in typing
  const [chosenCategory, setChosenCategory] = useState<string | null>(null); // null: from the URL
  const [currentPage, setCurrentPage] = useState(1);
  const [seenUrlSearch, setSeenUrlSearch] = useState(urlSearch);
  const [seenUrlCategory, setSeenUrlCategory] = useState(requestedCategory);
  if (urlSearch !== seenUrlSearch || requestedCategory !== seenUrlCategory) {
    // A new navbar search or category link while this page is open (adjusting state during render,
    // as React recommends): the URL wins over an earlier chip click, and paging starts again.
    setSeenUrlSearch(urlSearch);
    setSeenUrlCategory(requestedCategory);
    setSearch(urlSearch);
    setChosenCategory(null);
    setCurrentPage(1);
  }
  const [showFilters, setShowFilters] = useState(false);
  const [message, setMessage] = useState("");

  const wishlist = useSyncExternalStore(subscribeToShopStorage, getWishlistSnapshot, getEmptyWishlistSnapshot);
  const cartCount = useSyncExternalStore(subscribeToShopStorage, getCartCount, () => 0);

  // The URL's category matches by slug or, for older links, by name (null: no such category).
  const urlCategory = useMemo(() => matchUrlCategory(requestedCategory, categories), [requestedCategory, categories]);
  const selectedCategory = chosenCategory ?? urlCategory ?? ALL;
  // An unknown ?category= shows "not found" instead of the whole catalogue. Only once the categories
  // have loaded: if they failed, the products still load unfiltered (see below).
  const unknownCategory = chosenCategory === null && urlCategory === null && categoriesSettled && categories.length > 0;

  useEffect(() => {
    if (hasInitialCategories.current) return; // the server sent them
    const controller = new AbortController();
    listCategories(controller.signal)
      .then(setCategories)
      .catch(() => {
        // The product list shows its own error; the category chips just stay empty.
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesSettled(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setCurrentPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Wait for the category list when the URL asks for one, so the first request is already filtered.
  // If the category list fails, the products load unfiltered rather than waiting forever.
  const waitingForCategories = requestedCategory !== "" && chosenCategory === null && !categoriesSettled;

  const requestKey = `${currentPage}|${query}|${selectedCategory}|${reloadKey}`;

  useEffect(() => {
    if (waitingForCategories || unknownCategory) return;
    if (requestKey === initialKey.current) {
      initialKey.current = null;
      return;
    }
    const controller = new AbortController();
    listProducts(
      { page: currentPage, limit: ITEMS_PER_PAGE, q: query, category: selectedCategory || undefined },
      controller.signal
    )
      .then((page) =>
        setResult({ key: requestKey, products: page.items, pagination: page.pagination, error: "" })
      )
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({
          key: requestKey,
          products: [],
          pagination: null,
          error: apiErrorMessage(err, "We couldn't load the products. Please try again."),
        });
      });
    return () => controller.abort();
  }, [currentPage, query, selectedCategory, waitingForCategories, unknownCategory, requestKey]);

  const loading = result?.key !== requestKey;
  const products = result?.products ?? [];
  const pagination = result?.pagination ?? null;
  const error = loading ? "" : (result?.error ?? "");
  const totalPages = pagination?.totalPages ?? 0;

  // The pager sits below the grid, so after a page change bring the new results into view.
  const resultsRef = useRef<HTMLDivElement>(null);
  const goToPage = (page: number) => {
    if (totalPages < 1) return;
    const next = Math.min(Math.max(1, page), totalPages);
    if (next === currentPage) return;
    setCurrentPage(next);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  };
  const pageProductKey = products.map((product) => product._id).join("-");

  const messageTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(messageTimer.current), []);
  const showMessage = (text: string) => {
    setMessage(text);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(""), 2500);
  };

  useGSAP(
    () => {
      if (!pageRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      // The page title is not animated: it is the page's largest element, and hiding it until the
      // script runs delayed the first full paint (Lighthouse LCP) by over a second.
      tl.fromTo(".products-hero-description", { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 })
        .fromTo(".products-toolbar", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, "-=0.25")
        .fromTo(".products-filter-panel", { x: -25, opacity: 0 }, { x: 0, opacity: 1, duration: 0.65 }, "-=0.35")
        .fromTo(".products-category-chips", { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55 }, "-=0.4");
    },
    { scope: pageRef }
  );

  useGSAP(
    () => {
      const page = pageRef.current;
      if (!page) return;
      const cards = gsap.utils.toArray<HTMLElement>(".product-card", page);
      if (!cards.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(
        cards,
        { y: 35, opacity: 0, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.65,
          stagger: 0.075,
          ease: "power3.out",
          clearProps: "transform,opacity",
        }
      );
    },
    { dependencies: [pageProductKey], scope: pageRef, revertOnUpdate: true }
  );

  const handleToggleWishlist = (product: Product) => {
    const added = toggleWishlist(toShopItem(product));
    showMessage(added ? "Added to wishlist!" : "Removed from wishlist.");
  };

  const handleAddToCart = (product: Product) => {
    if (product.stock < 1) {
      showMessage(`${product.nameEn} is out of stock.`);
      return;
    }
    if (!addToCart(toShopItem(product), 1, { stock: product.stock })) {
      showMessage("You already have all the available stock in your cart, or your cart is full.");
      return;
    }
    showMessage(`${product.nameEn} added to cart!`);
  };

  const handleCategory = (slug: string) => {
    setChosenCategory(slug);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setQuery("");
    setChosenCategory(ALL);
    setCurrentPage(1);
  };

  const categoryChips = [{ slug: ALL, name: "All" }, ...categories];
  const selectedName = categories.find((c) => c.slug === selectedCategory)?.name;

  return (
    <main ref={pageRef} className="min-h-screen bg-[#FBF7EF] text-[#1F1A14]">
      {/* Updated Header Section with Image Background */}
      <section className="relative w-full overflow-hidden bg-[#0E3B26] px-5 py-12 text-[#FBF7EF] sm:px-8 sm:py-16 md:py-20">
        {/* Background Image */}
        <Image
          src="/images/shopbaner.jpg" // <--- Updated to your exact file name and extension
          alt="Nepali groceries and spices"
          fill
          priority
          className="absolute inset-0 z-0 object-cover object-center"
        />
        
        {/* Dark Gradient Overlay for Text Readability */}
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#0E3B26]/95 via-[#0E3B26]/80 to-transparent" />

        {/* Text Content */}
        <div className="relative z-20 mx-auto max-w-[1440px]">
          <p className="products-hero-title text-3xl font-black tracking-[-0.04em] sm:text-4xl">
            Good things. <span className="text-[#F2B53A]">Better living.</span>
          </p>
          <p className="products-hero-description mt-3 max-w-2xl text-sm leading-6 text-[#D9E4DC] sm:text-base">
            Nepali and South Asian groceries, spices, snacks and household essentials, delivered across Malta and Gozo.
          </p>
        </div>
      </section>

      <section id={CATALOG_RESULTS_ID} className="mx-auto max-w-[1440px] scroll-mt-24 px-5 pb-24 pt-6 sm:px-8 md:pb-10 lg:py-10">
        <div className="products-toolbar mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F1A14]">{selectedName ?? "All Products"}</h1>
            <p className="mt-1 text-sm text-gray-600" aria-live="polite">
              {loading ? "Loading products..." : `Showing ${pagination?.total ?? 0} products`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* The navbar search sets ?search=; this shows it and clears it (the in-page box is gone). */}
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={`Clear search for ${search}`}
                className="flex max-w-[16rem] items-center gap-2 rounded-full border border-[#00A859]/40 bg-white py-2 pl-4 pr-3 text-sm font-medium text-[#00753E] transition hover:border-[#00753E]"
              >
                <span className="truncate">Results for &ldquo;{search}&rdquo;</span>
                <X size={15} aria-hidden="true" className="shrink-0" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E6DCC8] bg-white px-4 py-2 text-sm font-medium transition hover:border-[#00753E] lg:hidden"
            >
              {showFilters ? <X size={17} /> : <SlidersHorizontal size={17} />}
              Filters
            </button>
          </div>
        </div>

        {/* minmax(0,1fr) and min-w-0: the category chips scroll inside their own row instead of
            widening this column (a plain 1fr column grows to its content's minimum width). */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
          <aside
            className={`
              products-filter-panel
              ${showFilters ? "block" : "hidden"}
              h-fit rounded-2xl border border-[#E6DCC8] bg-white p-6
              lg:flex lg:h-auto lg:flex-col lg:border-0 lg:bg-[#F3EBDC] lg:p-5
            `}
          >
            <div className="mb-6 flex items-center justify-between">
              <h3 className="font-bold">Filters</h3>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-[#00753E] hover:underline"
              >
                Clear all
              </button>
            </div>

            <div>
              <h4 className="mb-3 text-sm font-semibold">Categories</h4>
              <div className="space-y-1">
                {categoryChips.map((category) => (
                  <button
                    type="button"
                    key={category.slug || "all"}
                    onClick={() => {
                      handleCategory(category.slug);
                      setShowFilters(false);
                    }}
                    className={`
                      flex min-h-[38px] w-full items-center rounded-lg px-3 text-left text-sm transition
                      ${
                        selectedCategory === category.slug
                          ? "bg-[#00753E] font-semibold text-white"
                          : "text-[#3D3427] hover:bg-white hover:text-[#00753E]"
                      }
                    `}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <div ref={resultsRef} className="min-w-0 scroll-mt-6">
            {/* One scrollable row of category chips below 1024 px (the edge fades hint that it scrolls);
                from 1024 px the left panel lists the categories. */}
            <div className="products-category-chips relative mb-6 lg:hidden">
              <div className="flex gap-2 overflow-x-auto whitespace-nowrap px-1 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {categoryChips.map((category) => (
                  <button
                    type="button"
                    key={category.slug || "all"}
                    onClick={() => handleCategory(category.slug)}
                    aria-pressed={selectedCategory === category.slug}
                    className={`
                      min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition
                      ${
                        selectedCategory === category.slug
                          ? "bg-[#00753E] text-white shadow-sm"
                          : "border border-[#E6DCC8] bg-white text-[#3D3427] hover:border-[#00A859] hover:text-[#00753E]"
                      }
                    `}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-[#FBF7EF]" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#FBF7EF]" />
            </div>

            {unknownCategory ? (
              <div className="flex min-h-[350px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white px-5 text-center">
                <h3 className="text-xl font-bold">Category not found</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-gray-600">
                  There&apos;s no category called &ldquo;{requestedCategory}&rdquo;. Choose one above, or see every product.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-6 rounded-xl bg-[#00753E] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#005C30]"
                >
                  Show all products
                </button>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex min-h-[350px] flex-col items-center justify-center rounded-2xl border border-dashed border-red-200 bg-white px-5 text-center"
              >
                <h3 className="text-xl font-bold">Products couldn&apos;t load</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-gray-600">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="mt-6 flex items-center gap-2 rounded-xl bg-[#00753E] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#005C30]"
                >
                  <RefreshCw size={16} /> Try Again
                </button>
              </div>
            ) : loading && products.length === 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4" aria-hidden="true">
                {Array.from({ length: ITEMS_PER_PAGE }, (_, index) => (
                  <div key={index} className="flex aspect-[4/5] flex-col overflow-hidden rounded-2xl border border-[#EADFCB] bg-white sm:aspect-square">
                    <div className="min-h-0 flex-1 animate-pulse bg-[#F3EDE1]" />
                    <div className="space-y-2 p-3">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-100" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
                      <div className="h-9 animate-pulse rounded-xl bg-gray-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : products.length > 0 ? (
              <div
                className={`grid grid-cols-2 gap-4 transition-opacity sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4 ${loading ? "opacity-60" : ""}`}
              >
                {products.map((product) => {
                  const isWishlisted = wishlist.some((item) => item.id === product._id);
                  const image = product.images[0]?.url;
                  const outOfStock = product.stock < 1;

                  return (
                    <article
                      key={product._id}
                      className="product-card group flex aspect-[4/5] flex-col overflow-hidden rounded-2xl border border-[#EADFCB] bg-white transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-[#7A5A2B]/10 sm:aspect-square"
                    >
                      {/* Square card (4:5 on phones, where a square would leave the photo too small). The image
                          takes whatever height the text below doesn't need; packs of every shape stay whole. */}
                      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#F3EDE1]">
                        <Link
                          href={`/products/${product.slug}`}
                          aria-label={`View ${product.nameEn}`}
                          className="relative block h-full w-full"
                        >
                          {image ? (
                            <ProductImage
                              src={image}
                              alt={product.nameEn}
                              sizes="(min-width: 1536px) 18vw, (min-width: 1280px) 24vw, (min-width: 1024px) 30vw, 50vw"
                              className="object-contain p-3 mix-blend-multiply transition duration-500 group-hover:scale-105 sm:p-4"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <PackageSearch size={40} className="text-[#8A5A12]/60" />
                              <span className="sr-only">No product image available</span>
                            </div>
                          )}
                        </Link>

                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(product)}
                          aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                          aria-pressed={isWishlisted}
                          className={`
                            absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm transition
                            ${isWishlisted ? "text-red-700" : "text-gray-600 hover:text-red-500"}
                          `}
                        >
                          <Heart size={17} fill={isWishlisted ? "currentColor" : "none"} />
                        </button>

  {product.offerPrice !== null && product.price > 0 && product.offerPrice > 0 && product.offerPrice < product.price && !outOfStock && (
  <span className="absolute left-2.5 top-2.5 rounded-full bg-[#F2A900] px-2.5 py-1 text-[11px] font-bold text-[#1F1A14]">
    −{Math.round((1 - (product.offerPrice / product.price)) * 100)}%
  </span>
)}

                        {outOfStock && (
                          <span className="absolute left-2.5 top-2.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-700 shadow-sm">
                            Out of stock
                          </span>
                        )}
                      </div>

                      {/* Fixed-height text block (one line each), so every card's photo is the same size. */}
                      <div className="shrink-0 px-3 pb-3 pt-2.5 sm:px-4">
                        <p className="hidden truncate text-[10px] font-semibold uppercase tracking-wider text-[#8A5A12] sm:block">
                          {product.category.name}
                        </p>

                        <Link href={`/products/${product.slug}`} title={product.nameEn}>
                          <h3 className="truncate text-sm font-bold text-[#1F1A14] transition group-hover:text-[#00753E] sm:mt-0.5 sm:text-base">
                            {product.nameEn}
                          </h3>
                        </Link>

                        <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-gray-600">
                          <p className="truncate">
                            {product.unit}
                            {/* The Nepali name only when it differs (many imported products repeat the English name). */}
                            {product.nameNp && product.nameNp !== product.nameEn && (
                              <span lang="ne"> · {product.nameNp}</span>
                            )}
                          </p>
                          {product.shopRating !== null && (
                            <span className="flex shrink-0 items-center gap-1 text-amber-700">
                              <Star size={12} fill="currentColor" aria-hidden="true" />
                              <span className="font-semibold text-gray-700">{product.shopRating}</span>
                              <span className="sr-only">shop rating out of 5</span>
                            </span>
                          )}
                        </div>

                        {/* Price and cart button on one row. The button shows its words from 1024 px;
                            below that it is an icon button whose name stays readable to screen readers. */}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="min-w-0 leading-tight">
                            <span
                              className={`block text-base font-bold sm:text-lg ${
                                product.offerPrice !== null ? "text-[#B5462E]" : "text-[#1F1A14]"
                              }`}
                            >
                              {formatPrice(product.offerPrice ?? product.price)}
                            </span>
                            {product.offerPrice !== null && (
                              <span className="block text-[11px] text-gray-600 line-through">{formatPrice(product.price)}</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddToCart(product)}
                            disabled={outOfStock}
                            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#00753E] px-2.5 text-xs font-semibold text-white transition hover:bg-[#005C30] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-700 lg:px-3.5 lg:text-sm"
                          >
                            <ShoppingCart size={16} aria-hidden="true" />
                            <span className="sr-only lg:not-sr-only">{outOfStock ? "Out of Stock" : "Add to Cart"}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex min-h-[350px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white px-5 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-gray-50 text-gray-600">
                  <PackageSearch size={30} />
                </div>
                <h3 className="text-xl font-bold">No products found</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-gray-600">
                  We couldn&apos;t find any products matching your search or filters. Try changing your selection.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-6 rounded-xl bg-[#00753E] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#005C30]"
                >
                  Clear Filters
                </button>
              </div>
            )}

            {totalPages > 1 && !error && !unknownCategory && (
              <nav aria-label="Product pages" className="mt-10 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                {/* Phones: arrows instead of words and slightly smaller buttons, so it fits one line. */}
                <button
                  type="button"
                  disabled={currentPage <= 1 || loading}
                  onClick={() => goToPage(currentPage - 1)}
                  aria-label="Previous page"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-gray-200 bg-white px-2 text-sm font-medium transition hover:border-[#00753E] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                >
                  <ChevronLeft size={18} className="sm:hidden" aria-hidden="true" />
                  <span className="hidden sm:inline">Previous</span>
                </button>
                {/* First, last, current and its neighbours: one line even on a phone (lib/pagination.ts). */}
                {pageWindow(currentPage, totalPages).map((page, index) =>
                  page === "gap" ? (
                    <span key={`gap-${index}`} aria-hidden="true" className="w-5 text-center text-sm text-gray-600 sm:w-6">
                      …
                    </span>
                  ) : (
                    <button
                      type="button"
                      key={page}
                      onClick={() => goToPage(page)}
                      disabled={loading}
                      aria-label={`Page ${page}`}
                      aria-current={currentPage === page ? "page" : undefined}
                      className={`
                        min-h-[40px] min-w-[40px] rounded-lg px-1 text-sm font-semibold transition
                        ${
                          currentPage === page
                            ? "bg-[#00753E] text-white shadow-sm"
                            : "border border-gray-200 bg-white hover:border-[#00753E]"
                        }
                      `}
                    >
                      {page}
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={currentPage >= totalPages || loading}
                  onClick={() => goToPage(currentPage + 1)}
                  aria-label="Next page"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-gray-200 bg-white px-2 text-sm font-medium transition hover:border-[#00753E] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight size={18} className="sm:hidden" aria-hidden="true" />
                </button>
                <p className="w-full pt-2 text-center text-xs text-gray-600" aria-live="polite">
                  Page {currentPage} of {totalPages}
                </p>
              </nav>
            )}
          </div>
        </div>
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

      <Link
        href="/cart"
        aria-label={`Open cart, ${cartCount} items`}
        className="fixed bottom-4 left-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[#00753E] text-white shadow-lg shadow-black/20 transition hover:scale-105 md:hidden"
      >
        <ShoppingCart size={22} />
        {cartCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#1F1A14] px-1 text-[10px] font-bold text-white">
            {cartCount}
          </span>
        )}
      </Link>
    </main>
  );
}

// Suspense fallback for the pages that render the catalogue. It takes the same height and
// background as the catalogue's <main>, so the prerendered page doesn't put the footer just below
// the header and then push it down when the catalogue mounts (Lighthouse measured a 0.93 layout
// shift on /products with fallback={null}).
export function ProductCatalogFallback() {
  return <div aria-hidden="true" className="min-h-screen bg-[#FBF7EF]" />;
}