// Real-backend checks for Phases 3–5 (catalogue, checkout, customer orders). Skipped unless
// API_INTEGRATION_URL is set; run against a local backend with an in-memory database (see
// auth.integration.test.ts). Uses the frontend's own services and checkout helpers.
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { ApiError } from "../../lib/api/client.ts";
import { buildPlaceOrderInput, createIdempotencyKeys } from "../../lib/checkout.ts";
import { deliveryPreview } from "../../lib/delivery.ts";
import { toShopItem, type CartItem } from "../../lib/shop-storage.ts";
import * as auth from "../../services/auth.services.ts";
import { getProduct, listCategories, listProducts } from "../../services/catalog.services.ts";
import { getMyOrder, listMyOrders, placeOrder } from "../../services/order.services.ts";
import type { Product } from "../../types/product.ts";
import { createBrowserFetch } from "../helpers/browser-fetch.ts";

const API = process.env.API_INTEGRATION_URL;
const skip = !API ? "API_INTEGRATION_URL not set" : false;
const run = Date.now().toString(36);
const PASSWORD = "Integration-pass-91"; // gitleaks:allow — synthetic test password for @example.test accounts on an isolated in-memory backend; not a real secret.

const newBrowser = () => {
  const browser = createBrowserFetch(process.env.INTEGRATION_PAGE_ORIGIN ?? "http://localhost:3000");
  globalThis.fetch = browser.browserFetch as typeof fetch;
};

const delivery = {
  name: "Anna Borg",
  phone: "7912 3456",
  address: "12, Triq il-Kbira",
  locality: "Birkirkara",
  time: "after 6pm",
  instructions: "Ring twice",
};

const cartOf = (...lines: Array<[Product, number]>): CartItem[] =>
  lines.map(([product, quantity]) => ({ ...toShopItem(product), quantity }));

const catalogue: Product[] = [];
const price = (p: Product) => p.offerPrice ?? p.price;
const find = (predicate: (p: Product) => boolean) => {
  const product = catalogue.find(predicate);
  assert.ok(product, "the seed catalogue has a product for this case");
  return product;
};

before(async () => {
  if (!API) return;
  process.env.NEXT_PUBLIC_API_URL = API;
  newBrowser();
  // The whole catalogue: the seed has few products in the €20–€30 and €30+ bands, and they needn't
  // be on the first pages.
  for (let page = 1; ; page++) {
    const result = await listProducts({ limit: 50, page });
    catalogue.push(...result.items);
    if (page >= result.pagination.totalPages) break;
  }
});

describe("catalogue against the real backend", { skip }, () => {
  test("categories have the shape the frontend uses", async () => {
    const categories = await listCategories();
    assert.ok(categories.length > 0);
    for (const c of categories) assert.deepEqual(Object.keys(c).sort(), ["_id", "name", "slug"]);
  });

  test("categories past the first page aren't dropped: small pages give the same full list", async () => {
    const all = await listCategories();
    const paged = await listCategories(undefined, 5);
    assert.ok(all.length > 5, "the seed has more categories than one page of 5");
    assert.deepEqual(paged.map((c) => c.slug), all.map((c) => c.slug));
    assert.equal(new Set(paged.map((c) => c._id)).size, paged.length, "no category twice");
  });

  test("a page of products matches the Product type, with pagination", async () => {
    const page = await listProducts({ page: 1, limit: 8 });
    assert.equal(page.items.length, 8);
    assert.deepEqual(Object.keys(page.pagination).sort(), ["limit", "page", "total", "totalPages"]);
    assert.equal(page.pagination.totalPages, Math.ceil(page.pagination.total / 8));
    const p = page.items[0];
    for (const key of ["_id", "nameEn", "nameNp", "slug", "price", "offerPrice", "priorLowestPrice", "unit", "stock", "category", "shopRating", "isFeatured", "images"]) {
      assert.ok(key in p, `product has ${key}`);
    }
    assert.ok(Number.isInteger(p.price), "prices are integer cents");
    assert.deepEqual(Object.keys(p.category).sort(), ["_id", "name", "slug"]);
  });

  test("search and the category filter run on the server", async () => {
    const target = catalogue[0];
    const word = target.nameEn.split(" ")[0];
    const searched = await listProducts({ q: word, limit: 50 });
    assert.ok(searched.items.some((p) => p._id === target._id), `"${word}" finds ${target.nameEn}`);

    const inCategory = await listProducts({ category: target.category.slug, limit: 50 });
    assert.ok(inCategory.items.length > 0);
    assert.ok(inCategory.items.every((p) => p.category.slug === target.category.slug));
  });

  test("product detail by slug, and a 404 for an unknown slug", async () => {
    const target = catalogue[1];
    const detail = await getProduct(target.slug);
    assert.equal(detail._id, target._id);
    assert.equal(typeof detail.description, "string");
    await assert.rejects(getProduct(`no-such-product-${run}`), { status: 404 });
  });
});

describe("checkout and orders against the real backend", { skip }, () => {
  let orderId = "";

  before(async () => {
    if (!API) return;
    newBrowser();
    await auth.registerUser({ username: "Store Customer", email: `store-${run}@example.test`, password: PASSWORD });
  });

  test("below €20 is refused with the backend's minimum, and nothing is ordered", async () => {
    const cheap = find((p) => price(p) < 2000 && p.stock > 0);
    const err = await placeOrder(buildPlaceOrderInput(cartOf([cheap, 1]), delivery), crypto.randomUUID()).catch((e) => e);
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, "MINIMUM_ORDER_NOT_MET");
    assert.deepEqual(err.details, { minimum: 2000, subtotal: price(cheap) });
  });

  test("€20 to €30 pays €5 delivery; the note keeps the time and the instructions", async () => {
    const mid = find((p) => price(p) >= 2000 && price(p) < 3000 && p.stock > 0);
    const cart = cartOf([mid, 1]);
    const order = await placeOrder(buildPlaceOrderInput(cart, delivery), crypto.randomUUID());
    assert.equal(order.subtotal, price(mid));
    assert.equal(order.deliveryFee, 500);
    assert.equal(order.total, price(mid) + 500);
    assert.equal(order.total, deliveryPreview(price(mid)).total, "the frontend preview matched the backend");
    assert.equal(order.status, "pending");
    assert.equal(order.paymentStatus, "pending");
    assert.equal(order.paymentMethod, "COD");
    assert.equal(order.delivery.note, "Preferred time: after 6pm\nRing twice");
    assert.equal(order.delivery.locality, "Birkirkara");
    assert.match(order.orderNumber, /^NG-\d{8}-\d{4}$/);
    orderId = order._id;
  });

  test("€30 or more has free delivery", async () => {
    const big = find((p) => price(p) >= 3000 && p.stock > 0);
    const order = await placeOrder(buildPlaceOrderInput(cartOf([big, 1]), { ...delivery, time: "", instructions: "" }), crypto.randomUUID());
    assert.equal(order.deliveryFee, 0);
    assert.equal(order.total, order.subtotal);
    assert.equal(order.delivery.note, "");
  });

  test("one key per checkout: a failed attempt doesn't bind it; after success a retry returns the same order and an edit is refused", async () => {
    const cheap = find((p) => price(p) < 2000 && p.stock > 0);
    const mid = find((p) => price(p) >= 2000 && price(p) < 3000 && p.stock > 1);
    const keys = createIdempotencyKeys();

    // The checkout's rule relies on this: a refused attempt stores nothing, so the key still works.
    await assert.rejects(placeOrder(buildPlaceOrderInput(cartOf([cheap, 1]), delivery), keys.current()), {
      code: "MINIMUM_ORDER_NOT_MET",
    });
    const input = buildPlaceOrderInput(cartOf([mid, 1]), delivery);
    const first = await placeOrder(input, keys.current());
    const retry = await placeOrder(input, keys.current());
    assert.equal(retry._id, first._id, "a double click or a retry after a lost answer places one order");

    // The customer edits the phone after a lost answer: same key, so no second order is placed.
    const edited = buildPlaceOrderInput(cartOf([mid, 1]), { ...delivery, phone: "79123456" });
    const sameOrder = await placeOrder(edited, keys.current()).catch((e) => e);
    if (sameOrder instanceof ApiError) {
      assert.equal(sameOrder.code, "IDEMPOTENCY_KEY_REUSED", "a real change is refused, never placed twice");
    } else {
      assert.equal(sameOrder._id, first._id, "a cosmetic change is the same order to the backend");
    }
    const changedCart = buildPlaceOrderInput(cartOf([mid, 2]), delivery);
    await assert.rejects(placeOrder(changedCart, keys.current()), { status: 422, code: "IDEMPOTENCY_KEY_REUSED" });
  });

  test("more than the stock is a 409 with what's left, which the checkout uses to fix the cart", async () => {
    // Re-read the product: earlier tests in this run may have bought some of it.
    const scarce = await getProduct(find((p) => p.stock > 0 && p.stock < 99 && price(p) * (p.stock + 1) >= 2000).slug);
    const err = await placeOrder(buildPlaceOrderInput(cartOf([scarce, scarce.stock + 1]), delivery), crypto.randomUUID()).catch((e) => e);
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, "ITEMS_UNAVAILABLE");
    const left = (err.details as { items: { productId: string; available: number }[] }).items;
    assert.deepEqual(left, [{ productId: scarce._id, available: scarce.stock }]);
  });

  test("My Orders lists the order, and its detail has items and the status timeline", async () => {
    const mine = await listMyOrders(1, 10);
    assert.ok(mine.items.some((o) => o._id === orderId));
    const detail = await getMyOrder(orderId);
    assert.equal(detail.items.length, 1);
    assert.deepEqual(Object.keys(detail.items[0]).sort(), ["nameSnapshot", "priceSnapshot", "productId", "qty", "unitSnapshot"]);
    assert.equal(detail.statusHistory[0].status, "pending");
    assert.ok(!("by" in detail.statusHistory[0]), "customers don't see who changed a status");
    assert.ok(!("user" in detail), "the customer view has no user field");
  });

  test("another customer can't open the order (404)", async () => {
    newBrowser();
    await auth.registerUser({ username: "Other Customer", email: `other-${run}@example.test`, password: PASSWORD });
    await assert.rejects(getMyOrder(orderId), { status: 404 });
  });
});
