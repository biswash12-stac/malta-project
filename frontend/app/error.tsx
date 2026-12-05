"use client";

// Shown when a page fails while rendering, instead of the framework's error screen. The error details
// are never shown to the visitor (they can contain internal information); "Try again" re-renders the page.
import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#FBF7EF] px-5 py-16">
      <div className="max-w-md text-center" role="alert">
        <h1 className="text-3xl font-bold tracking-tight text-[#1F1A14]">Something went wrong</h1>
        <p className="mt-4 text-[15px] leading-7 text-gray-600">
          This page couldn&apos;t be loaded. Please try again; if it keeps happening, come back in a few minutes.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="rounded-xl bg-green-800 px-6 py-3 text-sm font-semibold text-white transition hover:bg-green-900">
            Try again
          </button>
          <Link href="/" className="rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-800 transition hover:border-green-800">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
