import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import ProductCatalog, { ProductCatalogFallback } from "@/components/catalog/ProductCatalog";
import { getCatalogCategories, getCatalogFirstPage } from "@/lib/seo-data";
import { SITE_URL } from "@/lib/site";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript } from "@/lib/structured-data";

// The shop. With ?category=<slug> it is that category's page, with its own title, h1 and canonical URL.
// The first page of products (names, prices, availability, links) and the categories are fetched on the
// server, so they are in the first HTML; the catalogue then handles filters, search and paging in the
// browser as before, starting from that data. An unknown category renders the not-found page with noindex (status 200, as for products); a category with no products
// is not indexed. Searches (?search=) and old ?name= links load in the browser, as before.
type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };
const single = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const slug = single((await searchParams).category);
  const category = slug ? (await getCatalogCategories()).find((c) => c.slug === slug) : undefined;
  if (category) {
    const first = await getCatalogFirstPage(category.slug);
    return {
      title: category.name,
      description: `Shop ${category.name.toLowerCase()} online: Nepali and Asian groceries and household essentials delivered across Malta.`,
      alternates: { canonical: `/products?category=${encodeURIComponent(category.slug)}` },
      ...(first?.pagination.total === 0 && { robots: { index: false, follow: true } }),
    };
  }
  return {
    title: "Shop Nepali & Asian Groceries",
    description: "Browse every product: spices, lentils, rice, snacks, drinks and household essentials, delivered across Malta.",
    alternates: { canonical: "/products" },
  };
}

async function Catalog({ searchParams }: Props) {
  const params = await searchParams;
  const slug = single(params.category);
  const categories = await getCatalogCategories();
  if (slug && categories.length > 0 && !categories.some((c) => c.slug === slug)) notFound();
  if (params.search !== undefined || params.name !== undefined || categories.length === 0) return <ProductCatalog />;
  const first = await getCatalogFirstPage(slug ?? null);
  if (!first) return <ProductCatalog />;
  const category = slug ? categories.find((c) => c.slug === slug) : undefined;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/products" },
    ...(category ? [{ name: category.name, path: `/products?category=${encodeURIComponent(category.slug)}` }] : []),
  ];
  return (
    <>
      {/* The listed products and the page's place in the site, for search engines and answer engines. */}
      {first.products.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(itemListJsonLd(first.products, SITE_URL)) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(crumbs, SITE_URL)) }} />
      <ProductCatalog initial={{ categories, categorySlug: slug ?? "", products: first.products, pagination: first.pagination }} />
    </>
  );
}

export default function ProductsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<ProductCatalogFallback />}>
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}
