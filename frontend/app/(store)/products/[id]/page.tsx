import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import ProductDetailsPage from "@/components/product/ProductDetailsPage";
import { getProductPageData } from "@/lib/seo-data";
import { SITE_URL } from "@/lib/site";
import { breadcrumbJsonLd, jsonLdScript, productJsonLd } from "@/lib/structured-data";

// A product page, rendered on the server: the product (name as h1, price in EUR, availability,
// description, image, breadcrumbs) and links to products from the same category are in the first HTML,
// with Product and BreadcrumbList JSON-LD. The interactive parts (quantity, add to cart, wishlist) are
// the same client component as before, started from this data, so the browser doesn't fetch the product
// again. An unknown product renders the not-found page with noindex (status 200: with cacheComponents the static shell, and its status, is sent before the lookup). If the API can't be reached, the page falls back to loading
// in the browser, as it did before. The route segment is called [id] but holds the product's slug.
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const page = await getProductPageData(id);
  if (page.status !== "ok") return { title: "Product not found", robots: { index: false } };
  const p = page.product;
  const price = `€${((p.offerPrice ?? p.price) / 100).toFixed(2)}`;
  const description = (p.description?.trim() || `${p.nameEn}, ${p.unit}, ${price}. ${p.category.name}, delivered across Malta.`).slice(0, 160);
  return {
    title: p.nameEn,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { type: "website", url: `/products/${p.slug}`, title: p.nameEn, description, ...(p.images[0] && { images: [{ url: p.images[0].url, alt: p.nameEn }] }) },
    twitter: { card: p.images[0] ? "summary_large_image" : "summary", title: p.nameEn, description, ...(p.images[0] && { images: [p.images[0].url] }) },
  };
}

async function ProductContent({ params }: Props) {
  const { id } = await params;
  const page = await getProductPageData(id);
  if (page.status === "missing") notFound();
  if (page.status === "error") return <ProductDetailsPage />;
  const p = page.product;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/products" },
    { name: p.category.name, path: `/products?category=${encodeURIComponent(p.category.slug)}` },
    { name: p.nameEn, path: `/products/${p.slug}` },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(productJsonLd(p, SITE_URL)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(crumbs, SITE_URL)) }} />
      <ProductDetailsPage initial={{ product: p, related: page.related }} />
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="min-h-screen bg-canvas" />}>
      <ProductContent params={params} />
    </Suspense>
  );
}
