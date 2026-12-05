import assert from "node:assert/strict";
import { test } from "node:test";

import { absoluteUrl, siteUrlFrom } from "../lib/site.ts";
import { buildLlmsTxt } from "../lib/llms.ts";
import { breadcrumbJsonLd, itemListJsonLd, storeJsonLd, productJsonLd, jsonLdScript, websiteJsonLd } from "../lib/structured-data.ts";

test("siteUrlFrom uses NEXT_PUBLIC_SITE_URL's origin and falls back to localhost", () => {
  assert.equal(siteUrlFrom("https://shop.example.mt/"), "https://shop.example.mt");
  assert.equal(siteUrlFrom("https://shop.example.mt/some/path"), "https://shop.example.mt");
  assert.equal(siteUrlFrom(undefined), "http://localhost:3000");
  assert.equal(siteUrlFrom("not a url"), "http://localhost:3000");
  assert.equal(siteUrlFrom("ftp://shop.example.mt"), "http://localhost:3000", "only http(s)");
});

test("in production a missing, invalid or localhost NEXT_PUBLIC_SITE_URL is a hard error, never a silent localhost canonical", () => {
  for (const value of [undefined, "", "not a url", "http://localhost:3000", "https://127.0.0.1", "http://[::1]:3000", "ftp://shop.example.mt"]) {
    assert.throws(() => siteUrlFrom(value, "production"), /NEXT_PUBLIC_SITE_URL/, `should refuse ${JSON.stringify(value)}`);
  }
  assert.equal(siteUrlFrom("https://shop.example.mt/", "production"), "https://shop.example.mt");
});

test("in development and test the localhost fallback stays", () => {
  assert.equal(siteUrlFrom(undefined, "development"), "http://localhost:3000");
  assert.equal(siteUrlFrom("http://localhost:3000", "development"), "http://localhost:3000");
  assert.equal(siteUrlFrom(undefined, "test"), "http://localhost:3000");
});

test("absoluteUrl joins a path to the site URL", () => {
  assert.equal(absoluteUrl("/products/x", "https://shop.example.mt"), "https://shop.example.mt/products/x");
  assert.equal(absoluteUrl("products/x", "https://shop.example.mt"), "https://shop.example.mt/products/x");
});

const product = {
  nameEn: "Barilla Penne",
  slug: "barilla-penne",
  description: "Barilla Penne, 500 g.",
  price: 160,
  offerPrice: null,
  unit: "500 g",
  stock: 20,
  images: [{ url: "https://res.cloudinary.com/demo/image/upload/v1/products/a.webp" }],
};

test("productJsonLd: name, image, description and an EUR offer from the real price", () => {
  const ld = productJsonLd(product, "https://shop.example.mt");
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "Product");
  assert.equal(ld.name, "Barilla Penne");
  assert.deepEqual(ld.image, ["https://res.cloudinary.com/demo/image/upload/v1/products/a.webp"]);
  assert.equal(ld.description, "Barilla Penne, 500 g.");
  assert.deepEqual(ld.offers, {
    "@type": "Offer",
    price: "1.60",
    priceCurrency: "EUR",
    availability: "https://schema.org/InStock",
    url: "https://shop.example.mt/products/barilla-penne",
  });
  assert.equal("brand" in ld, false, "no brand is invented: the catalogue has no brand field");
});

test("productJsonLd uses the offer price when there is one, and OutOfStock at zero stock", () => {
  const ld = productJsonLd({ ...product, offerPrice: 120, stock: 0 }, "https://shop.example.mt");
  assert.equal(ld.offers.price, "1.20");
  assert.equal(ld.offers.availability, "https://schema.org/OutOfStock");
});

test("productJsonLd leaves out an empty image list and description", () => {
  const ld = productJsonLd({ ...product, images: [], description: "" }, "https://shop.example.mt");
  assert.equal("image" in ld, false);
  assert.equal("description" in ld, false);
});

test("storeJsonLd is a GroceryStore that only includes the business details that are filled in", () => {
  const empty = storeJsonLd({ name: "", address: "", email: "", phone: "", registrationNumber: "", vatNumber: "" }, "Bazaar", "https://shop.example.mt");
  assert.deepEqual(empty, {
    "@context": "https://schema.org",
    "@type": "GroceryStore",
    name: "Bazaar",
    url: "https://shop.example.mt",
    logo: "https://shop.example.mt/icon.png",
    image: "https://shop.example.mt/opengraph-image",
    areaServed: { "@type": "Country", name: "Malta" },
    currenciesAccepted: "EUR",
    paymentAccepted: "Cash",
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "MT",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 14,
      merchantReturnLink: "https://shop.example.mt/returns",
    },
  });
  assert.equal("address" in empty, false, "no placeholder address");
  assert.equal("telephone" in empty, false, "no placeholder phone");
  const full = storeJsonLd({ name: "Shop Ltd", address: "1 Main St, Valletta", email: "a@b.mt", phone: "+356 1", registrationNumber: "", vatNumber: "MT1" }, "Bazaar", "https://shop.example.mt");
  assert.equal(full.name, "Shop Ltd");
  assert.equal(full.email, "a@b.mt");
  assert.equal(full.telephone, "+356 1");
  assert.equal(full.vatID, "MT1");
  assert.deepEqual(full.address, { "@type": "PostalAddress", streetAddress: "1 Main St, Valletta", addressCountry: "MT" });
});

test("jsonLdScript escapes '<' so the data can't close the script tag", () => {
  const out = jsonLdScript({ name: "</script><script>alert(1)</script>" });
  assert.equal(out.includes("</script>"), false);
  assert.ok(out.includes("\\u003c/script>"));
});

test("breadcrumbJsonLd: ordered positions and absolute URLs from site-relative paths", () => {
  const ld = breadcrumbJsonLd(
    [
      { name: "Home", path: "/" },
      { name: "Shop", path: "/products" },
      { name: "Dairy & Eggs", path: "/products?category=dairy" },
      { name: "Greek Yogurt 1 kg", path: "/products/greek-yogurt-1-kg" },
    ],
    "https://shop.example.mt"
  );
  assert.equal(ld["@type"], "BreadcrumbList");
  assert.deepEqual(
    ld.itemListElement.map((i: { position: number; name: string; item: string }) => [i.position, i.name, i.item]),
    [
      [1, "Home", "https://shop.example.mt/"],
      [2, "Shop", "https://shop.example.mt/products"],
      [3, "Dairy & Eggs", "https://shop.example.mt/products?category=dairy"],
      [4, "Greek Yogurt 1 kg", "https://shop.example.mt/products/greek-yogurt-1-kg"],
    ]
  );
  const escaped = jsonLdScript(breadcrumbJsonLd([{ name: "</script><b>", path: "/" }], "https://s.mt"));
  assert.ok(!escaped.includes("</script"), "a name can't close the script tag");
  assert.ok(escaped.includes("u003c/script"), "it is escaped instead");
});

test("itemListJsonLd: the listed products in page order, with absolute URLs", () => {
  const list = itemListJsonLd([{ nameEn: "Basmati Rice", slug: "basmati-rice" }, { nameEn: "Masoor Dal", slug: "masoor-dal" }], "https://shop.example.mt");
  assert.deepEqual(list, {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Basmati Rice", url: "https://shop.example.mt/products/basmati-rice" },
      { "@type": "ListItem", position: 2, name: "Masoor Dal", url: "https://shop.example.mt/products/masoor-dal" },
    ],
  });
});

test("websiteJsonLd names the site and its address", () => {
  assert.deepEqual(websiteJsonLd("HamalBazar", "https://shop.example.mt"), {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "HamalBazar",
    url: "https://shop.example.mt",
    inLanguage: "en",
  });
});

test("buildLlmsTxt: what the shop is, its real delivery rules, categories and key pages", () => {
  const text = buildLlmsTxt({ siteName: "HamalBazar", siteUrl: "https://shop.example.mt", categories: [{ name: "Rice & Grains", slug: "rice-grains" }] });
  assert.ok(text.startsWith("# HamalBazar\n"));
  assert.ok(text.includes("Minimum order: €20.00"));
  assert.ok(text.includes("Delivery: €5.00 below €30.00; free from €30.00"));
  assert.match(text, /cash on delivery/i);
  assert.ok(text.includes("[Rice & Grains](https://shop.example.mt/products?category=rice-grains)"));
  for (const path of ["/delivery", "/returns", "/terms", "/privacy", "/sitemap.xml"]) assert.ok(text.includes(`https://shop.example.mt${path}`), path);
  assert.equal(/localhost|example\.test|\bTODO\b/.test(text), false);
});
