"use client";

// Home page "Offers": GET /products?onSale=true, one request for at most OFFER_COUNT products.
// The backend lists only products whose offerPrice is set, and only accepts an offerPrice below the
// lowest price of the last 30 days, so every card here is a real reduction. Prices are shown by
// ProductCard; which price is crossed out is still a client decision (FRONTEND_PROGRESS.md, Blocked).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import ProductCard from "@/components/product/ProductCard";
import { listProducts } from "@/services/catalog.services";
import { HOME_OFFER_COUNT as OFFER_COUNT } from "@/lib/catalog-page";
import type { Product } from "@/types/product";

// initial: the server's result (app/(store)/page.tsx), so the first HTML has the offers; then no fetch.
export default function HomeOffers({ initial }: { initial?: { items: Product[]; total: number } } = {}) {
  const [offers, setOffers] = useState<{ items: Product[]; total: number } | null>(initial ?? null);
  const fromServer = useRef(initial !== undefined);

  useEffect(() => {
    if (fromServer.current) return;
    const controller = new AbortController();
    listProducts({ onSale: true, limit: OFFER_COUNT }, controller.signal)
      .then((result) => setOffers({ items: result.items, total: result.pagination.total }))
      .catch((err: unknown) => {
        // Optional on the home page: hide it rather than show an error.
        if (!(err instanceof Error && err.name === "AbortError")) setOffers({ items: [], total: 0 });
      });
    return () => controller.abort();
  }, []);

  // No offers right now (or they couldn't load): no section, rather than an empty promise.
  if (offers !== null && offers.items.length === 0) return null;

  return (
    <section
      id="offers"
      aria-labelledby="offers-heading"
      className="mx-auto max-w-7xl scroll-mt-24 px-5 py-12 md:px-8 md:py-16"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-green-700">On offer now</p>
          <h2 id="offers-heading" className="text-2xl font-bold text-gray-900 md:text-3xl">
            Offers
          </h2>
          <p className="mt-2 text-sm text-gray-600">Products with a reduced price today.</p>
        </div>

        <Link
          href="/products"
          className="text-sm font-semibold text-green-700 underline-offset-4 hover:underline"
        >
          Browse all products
        </Link>
      </div>

      <div
        className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
        aria-busy={offers === null}
      >
        {offers === null
          ? Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-72 animate-pulse rounded-2xl bg-gray-100" aria-hidden="true" />
            ))
          : offers.items.map((product) => <ProductCard key={product._id} product={product} />)}
      </div>

      {offers !== null && offers.total > offers.items.length && (
        <p className="mt-6 text-sm text-gray-600">
          Showing the {offers.items.length} newest of {offers.total} offers. Offer prices are also shown
          on products throughout the shop.
        </p>
      )}
    </section>
  );
}
