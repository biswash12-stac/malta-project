"use client";

// The category cards on /categories, in the image-led design from PR #16, on the real API: every
// visible category, its real product count and its image: the category's own when the admin set one,
// otherwise the newest product's first photo (services/catalog → listCategoryOverview). Each card is a plain link to the shop filtered to that
// category (/products?category=<slug>).
//
// Fetched in the browser, not on the server: a server fetch would come from the frontend server's IP
// and share the API's per-IP rate limit across all visitors, and caching it instead would show
// category changes late with no way to refresh on demand.
import { useEffect, useState } from "react";
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import { ArrowRight } from "lucide-react";

import { apiErrorMessage } from "@/lib/api/client";
import { categoryInitials, productCountLabel } from "@/lib/category-display";
import { shopCategoryPath } from "@/lib/navigation";
import { listCategoryOverview, type CategoryOverview } from "@/services/catalog.services";

// Two columns even on phones, so 16 image cards don't become one very long list; 3 on tablets, 4 from
// laptops up.
const GRID = "grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4";
// One aspect ratio for every card's visual, photo or not, so rows line up.
const VISUAL = "relative aspect-[4/3] overflow-hidden bg-[#F3EDE1]";

export default function CategoryGrid() {
  const [state, setState] = useState<{ tiles: CategoryOverview[]; error: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listCategoryOverview(controller.signal)
      .then((tiles) => setState({ tiles, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setState({ tiles: [], error: apiErrorMessage(err, "We couldn't load the categories.") });
      });
    return () => controller.abort();
  }, [reloadKey]);

  if (state === null) {
    return (
      <>
        <p role="status" className="sr-only">
          Loading categories
        </p>
        <ul aria-hidden="true" className={GRID}>
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index} className="overflow-hidden rounded-2xl border border-[#E6DCC8] bg-white">
              <div className={`${VISUAL} animate-pulse motion-reduce:animate-none`} />
              <div className="space-y-2 p-3 sm:p-5">
                <div className="h-4 w-3/4 animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100 motion-reduce:animate-none" />
              </div>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (state.error) {
    return (
      <div role="alert" className="rounded-2xl border border-gray-200 bg-white px-5 py-6 text-sm text-gray-700">
        {state.error}{" "}
        <button
          type="button"
          onClick={() => {
            setState(null);
            setReloadKey((key) => key + 1);
          }}
          className="font-semibold text-green-700 underline"
        >
          Try again
        </button>
      </div>
    );
  }

  if (state.tiles.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E6DCC8] bg-white px-6 py-12 text-center">
        <p className="text-lg font-semibold text-[#1F1A14]">No categories yet</p>
        <p className="mt-1 text-sm text-gray-600">
          Products will be grouped here once categories are added.{" "}
          <Link href="/products" className="font-semibold text-green-700 hover:underline">
            Browse all products
          </Link>
        </p>
      </div>
    );
  }

  return (
    <ul className={GRID}>
      {state.tiles.map(({ category, productCount, imageUrl }) => {
        const count = productCountLabel(productCount);
        return (
          <li key={category._id}>
            <Link
              href={shopCategoryPath(category.slug)}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6DCC8] bg-white transition duration-300 hover:border-[#00A859] hover:shadow-xl motion-safe:hover:-translate-y-1"
            >
              <div className={VISUAL}>
                {imageUrl ? (
                  // The category's newest product photo. Decorative: the card's text names the category.
                  <ProductImage
                    src={imageUrl}
                    alt=""
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    className="object-cover transition duration-700 motion-safe:group-hover:scale-105"
                  />
                ) : (
                  // No product photo yet: the category's initials, never a stand-in picture.
                  // Padded at the bottom so the count pill never covers the initials.
                  <div aria-hidden="true" className="flex h-full w-full items-center justify-center pb-7 sm:pb-8">
                    <span className="flex size-14 items-center justify-center rounded-full bg-white/70 text-xl font-bold tracking-tight text-[#8A5A12] sm:size-24 sm:text-4xl">
                      {categoryInitials(category.name)}
                    </span>
                  </div>
                )}

                {count && (
                  <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#1F1A14] shadow-sm sm:bottom-4 sm:left-4 sm:px-3 sm:py-1.5 sm:text-xs">
                    {count}
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-3 sm:gap-3 sm:p-5">
                <span className="text-sm font-semibold leading-snug text-[#1F1A14] sm:text-lg">{category.name}</span>
                <span className="flex items-center justify-between border-t border-[#EFE6D6] pt-2 text-xs font-semibold text-[#8A5A12] sm:pt-3 sm:text-sm">
                  View products
                  <ArrowRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 transition motion-safe:group-hover:translate-x-1"
                  />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
