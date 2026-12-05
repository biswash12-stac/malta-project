import type { Metadata } from "next";
import Link from "next/link";

import CategoryGrid from "@/components/catalog/CategoryGrid";

// Category discovery only: each card opens the shop (/products) filtered to that category, where
// search, filters and pagination live. No brand in the title while the brand name is undecided.
export const metadata: Metadata = {
  title: "Product categories",
  description:
    "Browse every category in our Nepali grocery shop in Malta, see how many products each one has, and open it in the shop.",
  alternates: { canonical: "/categories" },
};

export default function CategoriesPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 sm:py-10 lg:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#1F1A14] sm:text-4xl">Categories</h1>
          <p className="mt-1.5 text-sm text-gray-600">Choose a category to see its products in the shop.</p>
        </div>
        <Link href="/products" className="py-1 text-sm font-semibold text-green-700 hover:underline">
          Browse all products
        </Link>
      </div>

      <CategoryGrid />
    </main>
  );
}
