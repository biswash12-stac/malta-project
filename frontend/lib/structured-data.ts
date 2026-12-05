// schema.org JSON-LD for search engines. Only facts the shop actually holds are included: the catalogue has
// no brand field, so no brand is invented; business details appear only once filled in (lib/business.ts).
import type { BusinessDetails } from "./business.ts";

type ProductForJsonLd = {
  nameEn: string;
  slug: string;
  description?: string;
  price: number; // cents
  offerPrice: number | null; // cents
  stock: number;
  images: { url: string }[];
};

// Breadcrumbs as shown on the page: site-relative paths, made absolute with the configured site URL.
export const breadcrumbJsonLd = (crumbs: { name: string; path: string }[], siteUrl: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((crumb, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: crumb.name,
    item: `${siteUrl}${crumb.path}`,
  })),
});

export const productJsonLd = (p: ProductForJsonLd, siteUrl: string) => {
  const cents = p.offerPrice ?? p.price;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nameEn,
    ...(p.images.length > 0 && { image: p.images.map((i) => i.url) }),
    ...(p.description?.trim() && { description: p.description.trim() }),
    offers: {
      "@type": "Offer",
      price: (cents / 100).toFixed(2),
      priceCurrency: "EUR",
      availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${siteUrl}/products/${p.slug}`,
    },
  };
};

// The shop as a GroceryStore (a LocalBusiness / Store subtype). Service area, currency and payment are the
// shop's own rules (delivery within Malta, cash on delivery, prices in euro). Contact details, address and
// VAT number appear only once filled in, in lib/business.ts: no placeholder is ever published.
export const storeJsonLd = (b: BusinessDetails, fallbackName: string, siteUrl: string) => ({
  "@context": "https://schema.org",
  "@type": "GroceryStore",
  name: b.name.trim() || fallbackName,
  url: siteUrl,
  logo: `${siteUrl}/icon.png`,
  image: `${siteUrl}/opengraph-image`,
  areaServed: { "@type": "Country", name: "Malta" },
  currenciesAccepted: "EUR",
  paymentAccepted: "Cash",
  // Shop-wide, not per product: fresh food and opened sealed goods are excepted (see /returns), and products
  // don't record which group they're in, so a per-product 14-day policy would be wrong for some of them.
  hasMerchantReturnPolicy: {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "MT",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 14,
    merchantReturnLink: `${siteUrl}/returns`,
  },
  ...(b.email.trim() && { email: b.email.trim() }),
  ...(b.phone.trim() && { telephone: b.phone.trim() }),
  ...(b.vatNumber.trim() && { vatID: b.vatNumber.trim() }),
  ...(b.address.trim() && { address: { "@type": "PostalAddress", streetAddress: b.address.trim(), addressCountry: "MT" } }),
});

// The products listed on a catalogue page, in page order (category pages and the shop).
export const itemListJsonLd = (products: { nameEn: string; slug: string }[], siteUrl: string) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: products.map((p, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: p.nameEn,
    url: `${siteUrl}/products/${p.slug}`,
  })),
});

// The site itself (home page). No SearchAction: Google retired the sitelinks search box.
export const websiteJsonLd = (name: string, siteUrl: string) => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name,
  url: siteUrl,
  inLanguage: "en",
});

// For <script type="application/ld+json">: escaping "<" means no value can close the script tag.
export const jsonLdScript = (data: unknown): string => JSON.stringify(data).replace(/</g, "\\u003c");
