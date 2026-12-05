"use client";

// The home page's category tiles: real categories from GET /categories (no invented names or product
// counts). Hidden while loading, and if the categories can't be loaded.
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import { useEffect, useRef, useState } from "react";

import { categoryInitials } from "@/lib/category-display";
import { shopCategoryPath } from "@/lib/navigation";
import { listCategories } from "@/services/catalog.services";
import { HOME_CATEGORY_TILES } from "@/lib/catalog-page";
import type { Category } from "@/types/category";

const TILES = HOME_CATEGORY_TILES;

// initial: the server's categories (app/(store)/page.tsx), so the first HTML has the tiles; then no fetch.
export default function ShopByCategory({ initial }: { initial?: Category[] } = {}) {
  const [categories, setCategories] = useState<Category[]>(initial?.slice(0, TILES) ?? []);
  const fromServer = useRef(initial !== undefined);

  useEffect(() => {
    if (fromServer.current) return;
    const controller = new AbortController();
    listCategories(controller.signal)
      .then((all) => setCategories(all.slice(0, TILES)))
      .catch(() => {
        // Nothing to show: the section stays hidden rather than showing made-up categories.
      });
    return () => controller.abort();
  }, []);

  if (categories.length === 0) return null;

  return (
    <section className="bg-[#F3EDE1] py-14 md:py-16">

      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="mb-9 flex items-center justify-between">

          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-green-700">
              Explore our collection
            </p>

            <h2 className="text-2xl font-bold text-gray-900 md:text-3xl">
              Shop by Category
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Find everything you need in one place.
            </p>
          </div>

          <Link
            href="/categories"
            className="text-sm font-semibold text-green-700 underline-offset-4 hover:underline"
          >
            All Categories
          </Link>

        </div>

      
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">

          {categories.map((category) => {
            return (
              <Link
                key={category._id}
                href={shopCategoryPath(category.slug)}
                className="group flex flex-col items-center justify-center rounded-2xl border border-white bg-white px-3 py-6 text-center transition-all duration-300 hover:-translate-y-1 hover:border-green-300 hover:shadow-md"
              >
                <div className="relative mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[#F3EBDC] text-lg font-bold text-green-800 transition-colors group-hover:bg-green-700 group-hover:text-white">
                  {category.image?.url ? (
                    <ProductImage src={category.image.url} alt="" sizes="64px" className="object-cover" />
                  ) : (
                    <span aria-hidden="true">{categoryInitials(category.name)}</span>
                  )}
                </div>

                <h3 className="text-sm font-semibold text-gray-800">
                  {category.name}
                </h3>
              </Link>
            );
          })}

        </div>

      </div>
    </section>
  );
}
