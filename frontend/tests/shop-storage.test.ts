import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

import {
  addToCart,
  getCart,
  getCartCount,
  getWishlist,
  isInWishlist,
  MAX_ITEM_QUANTITY,
  saveCart,
  setCartQuantity,
  toggleWishlist,
} from "../lib/shop-storage.ts";

// A minimal in-memory localStorage for Node.
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

const ID_A = "6afddea4218322266533c477";
const ID_B = "6afddea4218322266533c478";
const productA = { id: ID_A, slug: "basmati-rice", name: "Basmati Rice", unit: "1 kg", price: 450, image: "" };
const productB = { id: ID_B, slug: "ghee", name: "Ghee", unit: "500 g", price: 1299, image: "https://res.cloudinary.com/x/image/upload/products/g.jpg" };

beforeEach(() => store.clear());

describe("cart storage", () => {
  test("adding the same product twice increases its quantity", () => {
    addToCart(productA);
    addToCart(productA, 2);
    addToCart(productB);
    assert.deepEqual(
      getCart().map((item) => [item.id, item.quantity]),
      [
        [ID_A, 3],
        [ID_B, 1],
      ]
    );
    assert.equal(getCartCount(), 4);
  });

  test("adding a product again refreshes its snapshot (price, name, image) to the latest", () => {
    addToCart(productA);
    addToCart({ ...productA, price: 300, name: "Basmati Rice (offer)" });
    assert.deepEqual(getCart(), [{ ...productA, price: 300, name: "Basmati Rice (offer)", quantity: 2 }]);
  });

  test("with a known stock, the total quantity never goes above it", () => {
    assert.equal(addToCart(productA, 5, { stock: 5 }), true);
    assert.equal(addToCart(productA, 5, { stock: 5 }), true);
    assert.equal(getCart()[0].quantity, 5);
    assert.equal(addToCart(productB, 1, { stock: 0 }), false, "out of stock adds nothing");
    assert.equal(getCart().length, 1);
  });

  test("quantities are capped at the backend's 99 per item", () => {
    addToCart(productA, 98);
    addToCart(productA, 5);
    assert.equal(getCart()[0].quantity, MAX_ITEM_QUANTITY);
    setCartQuantity(ID_A, 500);
    assert.equal(getCart()[0].quantity, 99);
  });

  test("setting a quantity to 0 removes the item", () => {
    addToCart(productA);
    setCartQuantity(ID_A, 0);
    assert.deepEqual(getCart(), []);
  });

  test("items saved by the old demo cart (numeric ids) or otherwise malformed are dropped on read", () => {
    store.set(
      "malta-cart",
      JSON.stringify([
        { id: 3, name: "Old demo item", price: 250, image: "", quantity: 1 },
        { id: "not-an-object-id", slug: "x", name: "x", unit: "", price: 1, image: "", quantity: 1 },
        { id: ID_A, slug: "basmati-rice", name: "Basmati Rice", unit: "1 kg", price: 450, image: "", quantity: 2.5 },
        { ...productB, quantity: 2 },
      ])
    );
    assert.deepEqual(getCart(), [{ ...productB, quantity: 2 }]);
  });

  test("a corrupted cart reads as empty instead of throwing", () => {
    store.set("malta-cart", "{not json");
    assert.deepEqual(getCart(), []);
  });

  test("saveCart writes only the validated fields", () => {
    saveCart([{ ...productA, quantity: 1, extra: "x" } as never]);
    assert.deepEqual(JSON.parse(store.get("malta-cart") ?? "[]"), [{ ...productA, quantity: 1 }]);
  });
});

describe("wishlist storage", () => {
  test("toggling adds a snapshot, toggling again removes it", () => {
    assert.equal(toggleWishlist(productA), true);
    assert.ok(isInWishlist(ID_A));
    assert.deepEqual(getWishlist(), [productA]);
    assert.equal(toggleWishlist(productA), false);
    assert.deepEqual(getWishlist(), []);
  });

  test("old numeric wishlist entries are dropped", () => {
    store.set("malta-wishlist", JSON.stringify([1, 2, productB]));
    assert.deepEqual(getWishlist(), [productB]);
  });
});
