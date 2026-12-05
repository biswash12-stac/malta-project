import type { Metadata } from "next";
import Link from "next/link";

// Shown for any unknown address (and when a page calls notFound()).
export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#FBF7EF] px-5 py-16">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-green-800">Error 404</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#1F1A14] sm:text-4xl">This page doesn&apos;t exist</h1>
        <p className="mt-4 text-[15px] leading-7 text-gray-600">
          The link may be old or mistyped. You can go back to the home page or browse the shop.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-xl bg-green-800 px-6 py-3 text-sm font-semibold text-white transition hover:bg-green-900">
            Home
          </Link>
          <Link href="/products" className="rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-800 transition hover:border-green-800">
            Shop
          </Link>
        </div>
      </div>
    </main>
  );
}
