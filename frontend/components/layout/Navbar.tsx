"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import AccountMenu, { MobileAccountSection } from "@/components/layout/AccountMenu";
import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import ProductImage from "@/components/ui/ProductImage";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";

import {
  Search,
  Heart,
  ShoppingCart,
  UserRound,
  X,
  ArrowRight,
  Menu,
} from "lucide-react";

import { useSyncExternalStore } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

import {
  getCartCount,
  subscribeToShopStorage,
} from "@/lib/shop-storage";

import { formatPrice } from "@/lib/money";
import { listProducts } from "@/services/catalog.services";
import type { Product } from "@/types/product";
import { moveActive, searchable, searchState, type StoredSearch } from "@/lib/search";

gsap.registerPlugin(useGSAP);

const navLinks = [
  { name: "Home", href: "/" },
  { name: "Shop", href: "/products" },
  { name: "Categories", href: "/categories" },
  { name: "My Orders", href: "/orders" },
];

// Shared look for the round icon buttons (wishlist, cart, search, menu).
const iconButton =
  "inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-800 transition-colors hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";

function NavbarContent() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const cartCount = useSyncExternalStore(
    subscribeToShopStorage,
    getCartCount,
    () => 0
  );

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Adds a soft shadow once the page is scrolled, so the sticky header separates from the content.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Phones: the header links are hidden below lg, so a menu button opens the same links in a panel.
  const [menuOpen, setMenuOpen] = useState(false);
  // Any route change closes it (logo, cart, account, back button), not just its own links:
  // adjusting state while rendering, as React recommends instead of an effect.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    menuPanelRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    // Widening to desktop (1024 px, where the inline links appear) closes the panel.
    const desktop = window.matchMedia("(min-width: 1024px)");
    const handleResize = () => desktop.matches && setMenuOpen(false);

    document.addEventListener("keydown", handleKey);
    desktop.addEventListener("change", handleResize);
    return () => {
      document.removeEventListener("keydown", handleKey);
      desktop.removeEventListener("change", handleResize);
    };
  }, [menuOpen]);

  const navbarRef = useRef<HTMLElement>(null);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const navLinkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const searchDropdownRef = useRef<HTMLDivElement>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      const navbar = navbarRef.current;
      const logo = logoRef.current;

      if (!navbar || !logo) return;

      const links = navLinkRefs.current.filter(
        (element): element is HTMLAnchorElement => element !== null
      );

      const icons = iconRefs.current.filter(
        (element): element is HTMLDivElement => element !== null
      );

      const timeline = gsap.timeline({
        defaults: {
          ease: "power3.out",
        },
      });

      timeline.from(navbar, {
        y: -35,
        opacity: 0,
        duration: 0.8,
      });

      timeline.from(
        logo,
        {
          y: 20,
          opacity: 0,
          scale: 0.9,
          duration: 0.65,
        },
        "-=0.4"
      );

      timeline.from(
        links,
        {
          y: 18,
          opacity: 0,
          duration: 0.55,
          stagger: 0.1,
        },
        "-=0.35"
      );

      timeline.from(
        icons,
        {
          y: 15,
          opacity: 0,
          scale: 0.85,
          duration: 0.45,
          stagger: 0.08,
        },
        "-=0.35"
      );

      return () => {
        timeline.kill();
      };
    },
    { scope: navbarRef }
  );

  useGSAP(
    () => {
      const dropdown = searchDropdownRef.current;

      if (!searchOpen || !dropdown) return;

      gsap.fromTo(
        dropdown,
        {
          opacity: 0,
          y: -12,
          scale: 0.96,
          transformOrigin: "top right",
        },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.35,
          ease: "power3.out",
        }
      );
    },
    {
      dependencies: [searchOpen],
      revertOnUpdate: true,
      scope: navbarRef,
    }
  );

  // Live search through GET /products?q= (English and Nepali names, description), after a short pause.
  // Results are kept with the query that produced them (lib/search.ts): results from an older query
  // are never shown or opened by Enter.
  // The backend matches whole words and the start of any word in either name ("re" finds Red Bull).
  // Each keystroke cancels the previous request, so at most one is in flight.
  const [searchResults, setSearchResults] = useState<StoredSearch<Product> | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  useEffect(() => {
    const query = searchQuery.trim();
    if (!searchable(query)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      listProducts({ q: query, limit: 6 }, controller.signal)
        .then((result) => setSearchResults({ query, items: result.items }))
        .catch((err: unknown) => {
          if (err instanceof Error && err.name === "AbortError") return;
          // Shown as an error for this query only; Enter still opens the full search page.
          setSearchResults({ query, items: [], failed: true });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);
  const {
    items: filteredProducts,
    settled: searchSettled,
    failed: searchFailed,
  } = searchState(searchResults, searchQuery);
  const showSuggestions = searchable(searchQuery);
  const optionId = (index: number) => `navbar-search-option-${index}`;

  // Keep the highlighted suggestion in view when the arrow keys move past the visible ones.
  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const searchStatus = !searchQuery.trim()
    ? ""
    : !showSuggestions
      ? "Type at least 2 characters for suggestions."
      : !searchSettled
        ? "Searching…"
        : searchFailed
          ? "Suggestions couldn't load. Press Enter to see all results."
          : filteredProducts.length === 0
            ? "No products found."
            : `${filteredProducts.length} suggestion${filteredProducts.length === 1 ? "" : "s"}. Use the up and down arrows to choose.`;

  useEffect(() => {
    if (!searchOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };

    // Escape closes the search and puts focus back on the button that opened it.
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setActiveIndex(-1);
        searchButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen) {
      inputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleSearchSubmit = (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    // Enter opens the highlighted suggestion; with none highlighted, the full results page.
    const chosen = activeIndex >= 0 ? filteredProducts[activeIndex] : undefined;
    const query = searchQuery.trim();
    if (chosen) {
      router.push(`/products/${chosen.slug}`);
    } else if (query) {
      router.push(`/products?search=${encodeURIComponent(query)}`);
    } else {
      return;
    }
    closeSearch();
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery("");
    setActiveIndex(-1);
  };

  return (
    <header
      ref={navbarRef}
      className={`sticky top-0 z-50 w-full border-b text-slate-900 backdrop-blur-md transition-shadow duration-300 supports-[backdrop-filter]:bg-white/80 ${
        scrolled
          ? "border-slate-200 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.18)]"
          : "border-slate-200/70"
      }`}
    >
      {/* Adjusted padding: px-3 on mobile to ensure the menu button fits. Increased height to fit larger logo. */}
      <nav className="relative mx-auto flex h-20 max-w-[1600px] items-center justify-between px-3 sm:h-24 sm:px-6 md:px-10">
        <Link
          ref={logoRef}
          href="/"
          aria-label={`${SITE_NAME} home`}
          className="mr-2 flex shrink-0 items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:mr-4"
        >
          {/* Increased logo sizes across breakpoints */}
          <div className="flex h-16 w-32 items-center sm:h-20 sm:w-44 md:h-24 md:w-56">
            <Image
              src="/hamalBazarlogo.png"
              alt={SITE_NAME}
              width={200}
              height={106}
              className="h-full w-full object-contain object-left"
              priority
            />
          </div>
        </Link>

        <div className="hidden min-w-0 flex-1 items-center justify-center gap-1 px-4 lg:flex xl:gap-2">
          {navLinks.map((link, index) => {
            const isActive =
              pathname === link.href ||
              (link.href !== "/" && pathname.startsWith(link.href));

            return (
              <Link
                key={link.name}
                ref={(element) => {
                  navLinkRefs.current[index] = element;
                }}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative whitespace-nowrap rounded-full px-4 py-2 text-base font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 xl:px-5 ${
                  isActive
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-slate-800 hover:bg-slate-100 hover:text-emerald-800"
                }`}
              >
                {link.name}
                <span
                  className={`absolute -bottom-0.5 left-1/2 h-[3px] -translate-x-1/2 rounded-full bg-[#35C477] transition-all duration-300 ${
                    isActive ? "w-6 opacity-100" : "w-0 opacity-0"
                  }`}
                />
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-2">
          <div ref={searchRef} className="relative">
            <div
              ref={(element) => {
                iconRefs.current[0] = element;
              }}
            >
              <button
                ref={searchButtonRef}
                type="button"
                aria-label="Search products"
                aria-expanded={searchOpen}
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen((previous) => !previous);
                }}
                className={`${iconButton} ${
                  searchOpen ? "bg-emerald-50 text-emerald-700" : ""
                }`}
              >
                {searchOpen ? <X size={22} /> : <Search size={22} />}
              </button>
            </div>

            {searchOpen && (
              <div
                ref={searchDropdownRef}
                // Phones: full width under the header (adjusted top to match new navbar height). Larger screens:
                // a panel under the icon.
                className="fixed inset-x-4 top-[92px] z-[100] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-slate-900/10 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+16px)] sm:w-[min(90vw,440px)] sm:top-[calc(100%+16px)]"
              >
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5"
                >
                  <Search size={20} className="shrink-0 text-slate-600" />

                  <input
                    ref={inputRef}
                    type="search"
                    role="combobox"
                    aria-label="Search products"
                    aria-autocomplete="list"
                    aria-expanded={filteredProducts.length > 0}
                    aria-controls="navbar-search-results"
                    aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setActiveIndex(-1);
                    }}
                    onKeyDown={(event) => {
                      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                      if (filteredProducts.length === 0) return;
                      // Home and End move the caret until a suggestion is highlighted.
                      if ((event.key === "Home" || event.key === "End") && activeIndex < 0) return;
                      event.preventDefault();
                      setActiveIndex((current) => moveActive(current, filteredProducts.length, event.key));
                    }}
                    placeholder="Search products in English or Nepali..."
                    className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500"
                  />

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveIndex(-1);
                        inputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="rounded-full p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                    >
                      <X size={18} />
                    </button>
                  )}
                </form>

                <div className="max-h-[420px] overflow-y-auto p-3">
                  {!searchQuery.trim() && (
                    <div className="py-8 text-center">
                      <Search size={30} className="mx-auto mb-3 text-slate-300" />

                      <p className="text-sm font-semibold text-slate-800">
                        Search for your favorite products
                      </p>

                      <p className="mt-1 text-xs text-slate-600">
                        Try Apple, Milk, स्याउ or दूध
                      </p>
                    </div>
                  )}

                  {/* Read out by screen readers as the suggestions change. */}
                  <p role="status" className="sr-only">
                    {searchStatus}
                  </p>

                  {searchQuery.trim() && !showSuggestions && (
                    <p className="py-8 text-center text-sm text-slate-600">
                      Keep typing for suggestions, or press Enter to search.
                    </p>
                  )}

                  {showSuggestions && filteredProducts.length > 0 && (
                    <>
                      <p
                        id="navbar-search-heading"
                        className="mb-2 px-2 text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        Suggestions ({filteredProducts.length})
                      </p>

                      <div
                        id="navbar-search-results"
                        role="listbox"
                        aria-labelledby="navbar-search-heading"
                        className="space-y-1"
                      >
                        {filteredProducts.map((product, index) => (
                          <Link
                            key={product._id}
                            id={optionId(index)}
                            role="option"
                            aria-selected={index === activeIndex}
                            tabIndex={-1}
                            href={`/products/${product.slug}`}
                            onClick={closeSearch}
                            onMouseEnter={() => setActiveIndex(index)}
                            className={`flex items-center gap-3 rounded-xl p-2 transition hover:bg-emerald-50 ${
                              index === activeIndex ? "bg-emerald-50 ring-2 ring-inset ring-emerald-600" : ""
                            }`}
                          >
                            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                              {product.images[0]?.url ? (
                                <ProductImage
                                  src={product.images[0].url}
                                  alt={product.nameEn}
                                  sizes="56px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-slate-600">
                                  No image
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="truncate text-sm font-semibold text-slate-900">
                                {product.nameEn}
                              </h4>

                              {product.nameNp && (
                                <p className="mt-0.5 text-xs text-slate-600">
                                  {product.nameNp}
                                </p>
                              )}

                              <p className="mt-1 text-sm font-bold text-emerald-800">
                                {formatPrice(product.offerPrice ?? product.price)}
                              </p>
                            </div>

                            <ArrowRight size={17} className="shrink-0 text-slate-500" />
                          </Link>
                        ))}
                      </div>
                    </>
                  )}

                  {showSuggestions && !searchSettled && (
                    <p className="py-8 text-center text-sm text-slate-600" aria-hidden="true">
                      Searching…
                    </p>
                  )}

                  {showSuggestions && searchSettled && searchFailed && (
                    <div className="py-8 text-center">
                      <p className="text-sm font-semibold text-red-700">Suggestions couldn&apos;t load</p>
                      <p className="mt-1 text-xs text-slate-600">
                        Check your connection, or press Enter to see all results.
                      </p>
                    </div>
                  )}

                  {showSuggestions &&
                    searchSettled &&
                    !searchFailed &&
                    filteredProducts.length === 0 && (
                      <div className="py-8 text-center">
                        <Search size={30} className="mx-auto mb-3 text-slate-300" />

                        <p className="text-sm font-semibold text-slate-800">
                          No products found
                        </p>

                        <p className="mt-1 text-xs text-slate-600">
                          Try the start of a product name, in English or Nepali.
                        </p>
                      </div>
                    )}
                </div>

                {searchQuery.trim() && (
                  <Link
                    href={`/products?search=${encodeURIComponent(searchQuery.trim())}`}
                    onClick={closeSearch}
                    className="flex items-center justify-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
                  >
                    See all results
                    <ArrowRight size={16} />
                  </Link>
                )}
              </div>
            )}
          </div>

          <div
            ref={(element) => {
              iconRefs.current[1] = element;
            }}
          >
            <Link href="/wishlist" aria-label="Wishlist" className={iconButton}>
              <Heart size={22} />
            </Link>
          </div>

          <div
            ref={(element) => {
              iconRefs.current[2] = element;
            }}
          >
            <Link
              href="/cart"
              aria-label={`Shopping cart with ${cartCount} items`}
              className={`${iconButton} relative`}
            >
              <ShoppingCart size={22} />

              {cartCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </Link>
          </div>

          <div
            ref={(element) => {
              iconRefs.current[3] = element;
            }}
            className="ml-1"
          >
            {isLoading ? (
              <div className="h-10 w-24 animate-pulse rounded-full bg-slate-200" />
            ) : user ? (
              <AccountMenu user={user} />
            ) : (
              <Link
                href="/login"
                aria-label="Login"
                /* Adjusted padding and text hidden on mobile */
                className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:px-5"
              >
                <UserRound size={18} />
                <span className="hidden sm:inline">Login</span>
              </Link>
            )}
          </div>

          <button
            ref={menuButtonRef}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => {
              setSearchOpen(false);
              setMenuOpen((open) => !open);
            }}
            className={`${iconButton} shrink-0 lg:hidden ${menuOpen ? "bg-emerald-50 text-emerald-700" : ""}`}
          >
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          ref={menuPanelRef}
          id="mobile-menu"
          className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 shadow-lg sm:px-6 lg:hidden"
        >
          <ul className="space-y-1">
            {navLinks.map((link) => {
              const isActive =
                pathname === link.href ||
                (link.href !== "/" && pathname.startsWith(link.href));
              return (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center justify-between rounded-xl px-4 py-3.5 text-base font-semibold transition-colors ${
                      isActive
                        ? "bg-emerald-50 text-emerald-800"
                        : "text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    {link.name}
                    <ArrowRight size={16} className={isActive ? "text-emerald-700" : "text-slate-400"} />
                  </Link>
                </li>
              );
            })}
          </ul>
          {user && <MobileAccountSection user={user} onDone={() => setMenuOpen(false)} />}
        </div>
      )}
    </header>
  );
}

export default function Navbar() {
  return (
    <Suspense
      fallback={
        <header className="sticky top-0 z-50 h-[80px] w-full border-b border-slate-200 bg-white sm:h-[96px]" />
      }
    >
      <NavbarContent />
    </Suspense>
  );
}