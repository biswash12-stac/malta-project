"use client";

// Home page "Featured Products": GET /products?featured=true. The admin chooses them with "featured".
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import ProductCard from "@/components/product/ProductCard";
import { listProducts } from "@/services/catalog.services";
import { HOME_FEATURED_COUNT as FEATURED_COUNT } from "@/lib/catalog-page";
import type { Product } from "@/types/product";

// initial: the server's result (app/(store)/page.tsx), so the first HTML has the products; then no fetch.
export default function FeaturedProducts({ initial }: { initial?: Product[] } = {}) {
  const [products, setProducts] = useState<Product[] | null>(initial ?? null);
  const fromServer = useRef(initial !== undefined);

  useEffect(() => {
    if (fromServer.current) return;
    const controller = new AbortController();
    listProducts({ featured: true, limit: FEATURED_COUNT }, controller.signal)
      .then((result) => setProducts(result.items))
      .catch((err: unknown) => {
        // The section is optional on the home page: hide it rather than show an error.
        if (!(err instanceof Error && err.name === "AbortError")) setProducts([]);
      });
    return () => controller.abort();
  }, []);

  if (products !== null && products.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 md:px-8 md:py-16 ">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-green-700">Our selection</p>
          <h2 className="text-2xl font-bold text-gray-900 md:text-3xl">Featured Products</h2>
          <p className="mt-2 text-sm text-gray-600">Fresh picks selected just for you.</p>
        </div>

        <Link
          href="/products"
          className="text-sm font-semibold text-green-700 underline-offset-4 hover:underline"
        >
          View All
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4" aria-busy={products === null}>
        {products === null
          ? Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-72 animate-pulse rounded-2xl bg-gray-100" aria-hidden="true" />
            ))
          : products.map((product) => <ProductCard key={product._id} product={product} />)}
      </div>
    </section>
  );
}
