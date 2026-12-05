// Real-backend checks for the 2026-11-29 round: stock history, password change, admin customers.
// Skipped unless API_INTEGRATION_URL and the admin login are set; run only against an isolated backend
// (see auth.integration.test.ts), on its own fresh backend.
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { ApiError } from "../../lib/api/client.ts";
import { changedProductFields } from "../../lib/admin-product-form.ts";
import {
  applyCurrentPrices,
  buildPlaceOrderInput,
  isPricesChanged,
} from "../../lib/checkout.ts";
import { toShopItem } from "../../lib/shop-storage.ts";
import { listProducts } from "../../services/catalog.services.ts";
import * as admin from "../../services/admin.services.ts";
import * as auth from "../../services/auth.services.ts";
import { placeOrder } from "../../services/order.services.ts";
import type { AdminProduct, ProductWriteInput } from "../../types/product.ts";
import { createBrowserFetch } from "../helpers/browser-fetch.ts";

const API = process.env.API_INTEGRATION_URL;
const ADMIN_EMAIL = process.env.INTEGRATION_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.INTEGRATION_ADMIN_PASSWORD;
const skip =
  !API || !ADMIN_EMAIL || !ADMIN_PASSWORD
    ? "API_INTEGRATION_URL and the admin login are needed"
    : false;
const run = Date.now().toString(36);
const PASSWORD = "Round-One-pass-71"; // gitleaks:allow — synthetic test password for @example.test accounts on an isolated in-memory backend; not a real secret.
const NEW_PASSWORD = "Round-One-new-82"; // gitleaks:allow — synthetic test password for @example.test accounts on an isolated in-memory backend; not a real secret.

// The full input the product form builds from a loaded product, with the admin's edits on top.
const formInput = (
  p: AdminProduct,
  edits: Partial<ProductWriteInput>,
): ProductWriteInput => ({
  nameEn: p.nameEn,
  nameNp: p.nameNp,
  category: p.category._id,
  price: p.price,
  offerPrice: p.offerPrice,
  unit: p.unit,
  stock: p.stock,
  sku: p.sku ?? null,
  description: p.description,
  images: p.images,
  shopRating: p.shopRating,
  isFeatured: p.isFeatured,
  isActive: p.isActive,
  ...edits,
});

const browsers = new Map<string, ReturnType<typeof createBrowserFetch>>();
const as = (name: string) => {
  if (!browsers.has(name))
    browsers.set(name, createBrowserFetch("http://localhost:3000"));
  globalThis.fetch = browsers.get(name)!.browserFetch as typeof fetch;
};

before(async () => {
  if (skip) return;
  process.env.NEXT_PUBLIC_API_URL = API;
  as("admin");
  const result = await auth.loginUser({
    email: ADMIN_EMAIL!,
    password: ADMIN_PASSWORD!,
  });
  assert.ok("user" in result && result.user.role === "admin");
});

describe("stock history against the real backend", { skip }, () => {
  test("a change with a reason is recorded; a refused stale change records nothing", async () => {
    as("admin");
    const [listed] = (
      await admin.listAdminProducts({ limit: 1, sort: "stock-desc" })
    ).items;
    const product = await admin.getAdminProduct(listed._id);
    const before = (await admin.getStockHistory(product._id)).pagination.total;

    const changes = changedProductFields(
      product,
      formInput(product, { stock: product.stock + 5 }),
      "  IT delivery  ",
    );
    assert.deepEqual(changes, {
      stock: product.stock + 5,
      expectedStock: product.stock,
      stockReason: "IT delivery",
    });
    const updated = await admin.updateProduct(product._id, changes);
    assert.equal(updated.stock, product.stock + 5);

    const history = await admin.getStockHistory(product._id);
    assert.equal(history.pagination.total, before + 1);
    const [entry] = history.items;
    assert.deepEqual(
      {
        before: entry.before,
        after: entry.after,
        change: entry.change,
        reason: entry.reason,
        by: entry.by?.username,
      },
      {
        before: product.stock,
        after: product.stock + 5,
        change: 5,
        reason: "IT delivery",
        by: "IT Admin",
      },
    );

    // A customer order lands; the admin's form still has the old stock: refused, and nothing recorded.
    as("buyer");
    await auth.registerUser({
      username: "IT Buyer",
      email: `it-buyer-${run}@example.test`,
      password: PASSWORD,
    });
    const order = await placeOrder(
      {
        items: [
          {
            productId: product._id,
            qty: Math.max(
              1,
              Math.ceil(2000 / (updated.offerPrice ?? updated.price)),
            ),
            price: updated.offerPrice ?? updated.price,
          },
        ],
        delivery: {
          name: "IT Buyer",
          phone: "79123456",
          address: "1 Test Street",
          locality: "Valletta",
        },
      },
      crypto.randomUUID(),
    );
    assert.ok(order._id);
    as("admin");
    const stale = changedProductFields(
      updated,
      formInput(updated, { stock: 999 }),
      "Should not be recorded",
    );
    await assert.rejects(
      admin.updateProduct(product._id, stale),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, "STOCK_CHANGED");
        return true;
      },
    );
    const after = await admin.getStockHistory(product._id);
    assert.equal(
      after.pagination.total,
      before + 1,
      "no entry for the refused change",
    );
    assert.notEqual((await admin.getAdminProduct(product._id)).stock, 999);
  });
});

describe("password change against the real backend", { skip }, () => {
  test("a wrong current password changes nothing and signs nobody out", async () => {
    const email = `it-pw-wrong-${run}@example.test`;
    as("pw-wrong");
    await auth.registerUser({
      username: "IT Wrong",
      email,
      password: PASSWORD,
    });
    as("pw-wrong-other");
    assert.ok("user" in (await auth.loginUser({ email, password: PASSWORD })));

    as("pw-wrong");
    await assert.rejects(
      auth.changePassword("Not-The-Password-1", NEW_PASSWORD),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(
          err.status,
          400,
          "a 400, not a 401 that would trigger refresh and logout",
        );
        assert.deepEqual(
          (err.details as { currentPassword: string[] }).currentPassword,
          ["Current password is incorrect"],
        );
        return true;
      },
    );
    assert.equal(
      (await auth.fetchCurrentUser()).email,
      email,
      "this session still works",
    );
    as("pw-wrong-other");
    assert.equal(
      (await auth.fetchCurrentUser()).email,
      email,
      "the other session still works",
    );
  });

  test("a correct change keeps this device signed in and signs the other device out", async () => {
    const email = `it-pw-ok-${run}@example.test`;
    as("pw-ok");
    await auth.registerUser({
      username: "IT Change",
      email,
      password: PASSWORD,
    });
    as("pw-ok-other");
    assert.ok("user" in (await auth.loginUser({ email, password: PASSWORD })));

    as("pw-ok");
    assert.equal(
      (await auth.changePassword(PASSWORD, NEW_PASSWORD)).email,
      email,
    );
    assert.equal(
      (await auth.fetchCurrentUser()).email,
      email,
      "this device stays signed in",
    );
    as("pw-ok-other");
    await assert.rejects(auth.fetchCurrentUser(), { status: 401 });

    as("pw-ok-fresh");
    await assert.rejects(auth.loginUser({ email, password: PASSWORD }), {
      status: 401,
    });
    assert.ok(
      "user" in (await auth.loginUser({ email, password: NEW_PASSWORD })),
    );
  });
});

describe("admin customers against the real backend", { skip }, () => {
  test("search, detail with orders, and a customer is refused", async () => {
    as("admin");
    const found = await admin.listAdminUsers({ q: `it-buyer-${run}` });
    assert.equal(found.pagination.total, 1);
    const [buyer] = found.items;
    assert.deepEqual(Object.keys(buyer).sort(), [
      "_id",
      "createdAt",
      "email",
      "emailVerified",
      "role",
      "twoFactorEnabled",
      "username",
    ]);
    const detail = await admin.getAdminUser(buyer._id);
    assert.equal(detail.orders.count, 1);
    assert.equal(detail.orders.recent[0].status, "pending");

    as("buyer");
    await assert.rejects(admin.listAdminUsers(), { status: 403 });
  });
});

describe(
  "checkout price changes against the real backend (R-09)",
  { skip },
  () => {
    test("a price raised after the cart was filled is confirmed before the order is placed", async () => {
      as("r09-buyer");
      await auth.registerUser({
        username: "IT Prices",
        email: `it-prices-${run}@example.test`,
        password: PASSWORD,
      });
      const listed = (await listProducts({ limit: 50 })).items.find(
        (p) => p.offerPrice === null && p.stock >= 3 && p.price * 2 >= 2000,
      );
      assert.ok(listed, "a product without an offer to raise");
      let cart = [{ ...toShopItem(listed), quantity: 2 }];
      const form = {
        name: "IT Prices",
        phone: "79123456",
        address: "1 Test Street",
        locality: "Valletta",
        time: "",
        instructions: "",
      };

      as("admin");
      await admin.updateProduct(listed._id, { price: listed.price + 100 });

      as("r09-buyer");
      const key = crypto.randomUUID();
      const refused = await placeOrder(
        buildPlaceOrderInput(cart, form),
        key,
      ).catch((e) => e);
      assert.ok(
        refused instanceof ApiError && refused.code === "PRICES_CHANGED",
        String(refused),
      );
      assert.ok(isPricesChanged(refused.details));
      assert.deepEqual(refused.details.items, [
        {
          productId: listed._id,
          shownPrice: listed.price,
          currentPrice: listed.price + 100,
        },
      ]);

      cart = applyCurrentPrices(cart, refused.details.items);
      const order = await placeOrder(buildPlaceOrderInput(cart, form), key);
      assert.equal(order.subtotal, (listed.price + 100) * 2);
      assert.equal(
        order.total,
        refused.details.total,
        "the confirmed total is the one charged",
      );
      const again = await placeOrder(buildPlaceOrderInput(cart, form), key);
      assert.equal(again._id, order._id, "a double submit places one order");
    });
  },
);
