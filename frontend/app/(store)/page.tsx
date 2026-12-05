import FeaturedProducts from "@/components/layout/FeaturedProducts";
import HeroSlider from "@/components/layout/HeroSlider";
import HomeOffers from "@/components/layout/HomeOffers";
import ShopByCategory from "@/components/layout/ShopByCategory";
import CursorGlow from "@/components/ui/CursorGlow";
import BazaarIntro from "@/components/layout/BazaarInto"
import type { Metadata } from "next";
import { Suspense } from "react";
import { BUSINESS } from "@/lib/business";
import { getCatalogCategories, getHomeSections } from "@/lib/seo-data";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { jsonLdScript, storeJsonLd, websiteJsonLd } from "@/lib/structured-data";

// The home page keeps the site-wide default title; it sets its canonical URL and the shop's GroceryStore data.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// Offers, featured products and categories from the server, so the first HTML (what search engines and AI
// crawlers read) holds real products, prices and links. If the API can't be reached, the sections load in
// the browser as before; the fallback is exactly that.
async function HomeSections() {
  const [sections, categories] = await Promise.all([getHomeSections(), getCatalogCategories()]);
  return (
    <>
      <HomeOffers initial={sections?.offers} />
      <FeaturedProducts initial={sections?.featured} />
      <ShopByCategory initial={categories.length > 0 ? categories : undefined} />
    </>
  );
}

export default function Home() {
  return (
    <>
      {/* The page's one h1: what the shop is, in facts the site already states. Visually hidden so the
          approved design is unchanged; screen readers and search engines read it. */}
      <h1 className="sr-only">{SITE_NAME}: Nepali and Asian groceries delivered across Malta</h1>
      <BazaarIntro />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(storeJsonLd(BUSINESS, SITE_NAME, SITE_URL)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(websiteJsonLd(SITE_NAME, SITE_URL)) }} />

      <main className="w-full bg-canvas text-ink">
        <CursorGlow />
        <HeroSlider />
        <Suspense
          fallback={
            <>
              <HomeOffers />
              <FeaturedProducts />
              <ShopByCategory />
            </>
          }
        >
          <HomeSections />
        </Suspense>
      </main>
    </>
  );
}
