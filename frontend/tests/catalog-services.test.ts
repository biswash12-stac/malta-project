import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { listCategoryOverview, listProducts } from "../services/catalog.services.ts";

const realFetch = globalThis.fetch;
const realApiUrl = process.env.NEXT_PUBLIC_API_URL;
let urls: URL[] = [];

beforeEach(() => {
  urls = [];
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:4000";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(new URL(String(input)));
    const data = { items: [], pagination: { page: 1, limit: 8, total: 0, totalPages: 0 } };
    return new Response(JSON.stringify({ success: true, data }), {
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = realApiUrl;
});

test("onSale is sent only as onSale=true, which is the only value the backend accepts", async () => {
  await listProducts({ onSale: true, limit: 8 });
  await listProducts({ onSale: false, limit: 8 });
  await listProducts({ limit: 8 });

  assert.equal(urls[0].pathname, "/api/v1/products");
  assert.equal(urls[0].searchParams.get("onSale"), "true");
  assert.equal(urls[0].searchParams.get("limit"), "8");
  assert.equal(urls[1].searchParams.has("onSale"), false, "false means no filter");
  assert.equal(urls[2].searchParams.has("onSale"), false);
});

test("a blank search is left out, and featured=false is never sent", async () => {
  await listProducts({ q: "   ", featured: false });
  assert.equal(urls[0].search, "");
  await listProducts({ q: " re ", featured: true });
  assert.equal(urls[1].searchParams.get("q"), "re");
  assert.equal(urls[1].searchParams.get("featured"), "true");
});

test("category overview: real counts from each category's total, the newest image, and no guesses", async () => {
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(status === 200 ? { success: true, data } : { success: false }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const page = (items: unknown[], total: number) => ({
    items,
    pagination: { page: 1, limit: 1, total, totalPages: total },
  });
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    urls.push(url);
    if (url.pathname === "/api/v1/categories") {
      return json({
        items: [
          { _id: "c1", name: "Fruits", slug: "fruits" },
          { _id: "c2", name: "Tea", slug: "tea", image: { url: "https://res.cloudinary.com/x/categories/tea.jpg" } },
          { _id: "c3", name: "Snacks", slug: "snacks", image: { url: "https://res.cloudinary.com/x/categories/snacks.jpg" } },
        ],
        pagination: { page: 1, limit: 50, total: 3, totalPages: 1 },
      });
    }
    const slug = url.searchParams.get("category");
    if (slug === "fruits") return json(page([{ images: [{ url: "https://res.cloudinary.com/x/a.jpg" }] }], 12));
    if (slug === "tea") return json(page([{ images: [] }], 4));
    return json(null, 500); // snacks: the request fails
  }) as typeof fetch;

  const overview = await listCategoryOverview();

  assert.deepEqual(overview, [
    {
      category: { _id: "c1", name: "Fruits", slug: "fruits" },
      productCount: 12,
      imageUrl: "https://res.cloudinary.com/x/a.jpg",
    },
    // The category's own image comes first, even without a product photo, and even when its count failed.
    {
      category: { _id: "c2", name: "Tea", slug: "tea", image: { url: "https://res.cloudinary.com/x/categories/tea.jpg" } },
      productCount: 4,
      imageUrl: "https://res.cloudinary.com/x/categories/tea.jpg",
    },
    {
      category: { _id: "c3", name: "Snacks", slug: "snacks", image: { url: "https://res.cloudinary.com/x/categories/snacks.jpg" } },
      productCount: null,
      imageUrl: "https://res.cloudinary.com/x/categories/snacks.jpg",
    },
  ]);
  const productCalls = urls.filter((u) => u.pathname === "/api/v1/products");
  assert.equal(productCalls.length, 3, "one request per category");
  for (const call of productCalls) assert.equal(call.searchParams.get("limit"), "1", "only the total is needed");
});

test("category overview stops when the page is left (aborted)", async () => {
  const controller = new AbortController();
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/categories") {
      controller.abort();
      const data = { items: [{ _id: "c1", name: "Tea", slug: "tea" }], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } };
      return new Response(JSON.stringify({ success: true, data }), { headers: { "Content-Type": "application/json" } });
    }
    throw new DOMException("aborted", "AbortError");
  }) as typeof fetch;
  await assert.rejects(listCategoryOverview(controller.signal), { name: "AbortError" });
});
