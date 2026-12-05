// Real-backend checks for Phase 6 (admin). Skipped unless API_INTEGRATION_URL is set; run against a
// local backend with an in-memory database (see auth.integration.test.ts). Needs the admin login.
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { ApiError } from "../../lib/api/client.ts";
import { buildPlaceOrderInput } from "../../lib/checkout.ts";
import { eurosToCents } from "../../lib/money.ts";
import { maltaDayRange, nextStatuses } from "../../lib/order-display.ts";
import { toShopItem } from "../../lib/shop-storage.ts";
import * as admin from "../../services/admin.services.ts";
import * as auth from "../../services/auth.services.ts";
import { getProduct, listProducts } from "../../services/catalog.services.ts";
import { placeOrder } from "../../services/order.services.ts";
import type { OrderStatus } from "../../types/order.ts";
import { createBrowserFetch } from "../helpers/browser-fetch.ts";

const API = process.env.API_INTEGRATION_URL;
const ADMIN_EMAIL = process.env.INTEGRATION_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.INTEGRATION_ADMIN_PASSWORD;
const skip = !API || !ADMIN_EMAIL || !ADMIN_PASSWORD ? "API_INTEGRATION_URL and the admin login are needed" : false;
const run = Date.now().toString(36);

const browser = (origin = "http://localhost:3000") => {
  const b = createBrowserFetch(origin);
  globalThis.fetch = b.browserFetch as typeof fetch;
  return b;
};

// Two "browsers": one customer, one admin. Each call switches globalThis.fetch to the right one.
let asCustomer: () => void;
let asAdmin: () => void;

const placeTestOrder = async (minimumCents = 2000) => {
  asCustomer();
  // The whole catalogue: few seed products cost €20 or more, and they needn't be on the first page.
  const catalogue = [];
  for (let page = 1; ; page++) {
    const result = await listProducts({ limit: 50, page });
    catalogue.push(...result.items);
    if (page >= result.pagination.totalPages) break;
  }
  const product = catalogue.find((p) => (p.offerPrice ?? p.price) >= minimumCents && p.stock > 2);
  assert.ok(product);
  const order = await placeOrder(
    buildPlaceOrderInput([{ ...toShopItem(product), quantity: 1 }], {
      name: "Admin Test",
      phone: "79123456",
      address: "1 Main Street",
      locality: "Valletta",
      time: "",
      instructions: "",
    }),
    crypto.randomUUID()
  );
  return { order, product };
};

before(async () => {
  if (skip) return;
  process.env.NEXT_PUBLIC_API_URL = API;
  const customer = createBrowserFetch("http://localhost:3000");
  const adminBrowser = createBrowserFetch("http://localhost:3000");
  asCustomer = () => void (globalThis.fetch = customer.browserFetch as typeof fetch);
  asAdmin = () => void (globalThis.fetch = adminBrowser.browserFetch as typeof fetch);

  asCustomer();
  await auth.registerUser({ username: "Admin Flow Customer", email: `adminflow-${run}@example.test`, password: "Integration-pass-91" }); // gitleaks:allow — synthetic test password for @example.test accounts on an isolated in-memory backend; not a real secret.
  asAdmin();
  const result = await auth.loginUser({ email: ADMIN_EMAIL!, password: ADMIN_PASSWORD! });
  assert.ok("user" in result && result.user.role === "admin");
});

describe("admin orders against the real backend", { skip }, () => {
  test("an order moves along the whole path; the frontend offers exactly the allowed next steps", async () => {
    const { order } = await placeTestOrder();
    asAdmin();

    let current = await admin.getAdminOrder(order._id);
    assert.equal(current.user?.email, `adminflow-${run}@example.test`);
    const path: OrderStatus[] = ["confirmed", "packed", "out_for_delivery", "delivered"];
    for (const next of path) {
      assert.ok(nextStatuses(current.status).includes(next), `${current.status} → ${next} is offered`);
      current = await admin.updateOrderStatus(order._id, next, next === "packed" ? "Packed by test" : undefined);
      assert.equal(current.status, next);
    }
    assert.deepEqual(nextStatuses(current.status), []);
    const packedEntry = current.statusHistory.find((h) => h.status === "packed");
    assert.equal(packedEntry?.note, "Packed by test");
    assert.ok(packedEntry?.by, "the admin history records who made the change");
  });

  test("a jump outside the path is refused (409)", async () => {
    const { order } = await placeTestOrder();
    asAdmin();
    await assert.rejects(admin.updateOrderStatus(order._id, "delivered"), { status: 409, code: "INVALID_STATUS_TRANSITION" });
  });

  test("delivery date: set, clear, and refused once the order is final", async () => {
    const { order } = await placeTestOrder();
    asAdmin();
    let current = await admin.setOrderDeliveryDate(order._id, "2026-12-01");
    assert.equal(current.estimatedDeliveryDate?.slice(0, 10), "2026-12-01");
    current = await admin.setOrderDeliveryDate(order._id, null);
    assert.equal(current.estimatedDeliveryDate, null);
    await admin.updateOrderStatus(order._id, "cancelled");
    await assert.rejects(admin.setOrderDeliveryDate(order._id, "2026-12-02"), { status: 409 });
  });

  test("paid only after delivery, and only once", async () => {
    const { order } = await placeTestOrder();
    asAdmin();
    await assert.rejects(admin.markOrderPaid(order._id), { status: 409 });
    for (const next of ["confirmed", "packed", "out_for_delivery", "delivered"] as const) {
      await admin.updateOrderStatus(order._id, next);
    }
    const paid = await admin.markOrderPaid(order._id);
    assert.equal(paid.paymentStatus, "paid");
    await assert.rejects(admin.markOrderPaid(order._id), { status: 409 });
  });

  test("cancelling returns the stock once", async () => {
    const { order, product } = await placeTestOrder();
    const before = (await getProduct(product.slug)).stock;
    asAdmin();
    await admin.updateOrderStatus(order._id, "cancelled");
    asCustomer();
    assert.equal((await getProduct(product.slug)).stock, before + 1);
  });

  test("filters: status, a Malta day, and an exact order number", async () => {
    const { order } = await placeTestOrder();
    asAdmin();
    const pending = await admin.listAdminOrders({ status: "pending", limit: 50 });
    assert.ok(pending.items.every((o) => o.status === "pending"));
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Malta" }).format(new Date());
    const range = maltaDayRange(today);
    assert.ok(range);
    const todays = await admin.listAdminOrders({ ...range, limit: 50 });
    assert.ok(todays.items.some((o) => o._id === order._id), "today's Malta range includes the new order");
    const byNumber = await admin.listAdminOrders({ q: order.orderNumber });
    assert.deepEqual(byNumber.items.map((o) => o._id), [order._id]);
    assert.deepEqual(Object.keys(byNumber.items[0].delivery).sort(), ["locality", "name", "phone"]);
  });

  test("stats have the dashboard's three numbers", async () => {
    asAdmin();
    const stats = await admin.getAdminStats();
    assert.deepEqual(Object.keys(stats).sort(), ["ordersToday", "pendingOrders", "totalRevenue"]);
    assert.ok(stats.ordersToday >= 1);
  });

  test("a customer can't use admin routes (403)", async () => {
    asCustomer();
    await assert.rejects(admin.listAdminOrders(), { status: 403 });
    await assert.rejects(admin.createCategory(`Nope ${run}`), { status: 403 });
  });
});

describe("admin catalogue against the real backend", { skip }, () => {
  test("categories: create, duplicate refused, rename, hide, soft delete", async () => {
    asAdmin();
    const created = await admin.createCategory(`Test Spices ${run}`);
    assert.equal(created.isActive, true);
    await assert.rejects(admin.createCategory(`Test Spices ${run}`), { status: 409 });
    const renamed = await admin.updateCategory(created._id, { name: `Test Herbs ${run}` });
    assert.equal(renamed.name, `Test Herbs ${run}`);
    const hidden = await admin.updateCategory(created._id, { isActive: false });
    assert.equal(hidden.isActive, false);
    await admin.updateCategory(created._id, { isActive: true });
    assert.equal(await admin.deleteCategory(created._id), null);
    const listed = (await admin.listAdminCategories()).find((c) => c._id === created._id);
    assert.equal(listed?.isActive, false, "delete is a soft delete");
  });

  test("the admin category list reads every page, hidden categories included", async () => {
    asAdmin();
    const all = await admin.listAdminCategories();
    const paged = await admin.listAdminCategories(undefined, 4);
    assert.ok(all.length > 4, "the seed has more categories than one page of 4");
    assert.deepEqual(paged.map((c) => c._id), all.map((c) => c._id));
    assert.ok(paged.some((c) => c.isActive === false), "hidden (soft-deleted) categories are listed for the admin");
  });

  test("products: create in cents, offer must be lower, update, hide, soft delete", async () => {
    asAdmin();
    const category = (await admin.listAdminCategories()).find((c) => c.isActive);
    assert.ok(category);
    const price = eurosToCents("4.50");
    assert.equal(price, 450);
    const product = await admin.createProduct({
      nameEn: `Test Lentils ${run}`,
      nameNp: "मसुरो",
      price: price!,
      unit: "1 kg",
      stock: 10,
      category: category._id,
      description: "Test product",
      images: [],
      shopRating: null,
      offerPrice: null,
      isFeatured: false,
      isActive: true,
    });
    assert.equal(product.price, 450);
    assert.equal(product.category._id, category._id);

    await assert.rejects(admin.updateProduct(product._id, { offerPrice: 450 }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, "VALIDATION_ERROR");
      return true;
    });
    // A stock change names the stock the form was loaded with (expectedStock; 409 STOCK_CHANGED if it moved).
    const updated = await admin.updateProduct(product._id, { stock: 3, expectedStock: 10, isFeatured: true });
    assert.equal(updated.stock, 3);
    assert.equal(updated.isFeatured, true);

    const hidden = await admin.updateProduct(product._id, { isActive: false });
    assert.equal(hidden.isActive, false);
    asCustomer();
    await assert.rejects(getProduct(product.slug), { status: 404 }, "hidden products aren't public");
    asAdmin();
    await admin.updateProduct(product._id, { isActive: true });
    await admin.deleteProduct(product._id);
    assert.equal((await admin.getAdminProduct(product._id)).isActive, false, "delete is a soft delete");
  });

  test("image uploads need Cloudinary on the server (503 here, as the harness has none)", async () => {
    asAdmin();
    await assert.rejects(admin.getUploadSignature(), { status: 503, code: "UPLOADS_NOT_CONFIGURED" });
  });
});

void browser;
