import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../lib/api/client.ts";
import {
  changedProductFields,
  productSaveErrors,
  stockReasonProblem,
  validateProductForm,
  type ProductFormValues,
} from "../lib/admin-product-form.ts";
import type { AdminProduct } from "../types/product.ts";

const values = (overrides: Partial<ProductFormValues> = {}): ProductFormValues => ({
  nameEn: "Basmati Rice",
  nameNp: "बासमती चामल",
  category: "6b0000000000000000000001",
  price: "4.50",
  offerPrice: "",
  costPrice: "",
  unit: "1 kg",
  stock: "10",
  sku: "",
  description: "",
  shopRating: "",
  isFeatured: false,
  isActive: true,
  ...overrides,
});

const product: AdminProduct = {
  _id: "6b00000000000000000000aa",
  nameEn: "Basmati Rice",
  nameNp: "बासमती चामल",
  slug: "basmati-rice",
  price: 450,
  offerPrice: null,
  priorLowestPrice: null,
  unit: "1 kg",
  stock: 10,
  shopRating: null,
  isFeatured: false,
  images: [],
  description: "",
  isActive: true,
  createdAt: "2026-11-28T00:00:00.000Z",
  updatedAt: "2026-11-28T00:00:00.000Z",
  category: { _id: "6b0000000000000000000001", name: "Rice", slug: "rice", isActive: true },
};

test("a valid form becomes the API input, prices in cents, SKU normalized or null", () => {
  const { input, errors } = validateProductForm(values({ sku: "  ri-1kg " }), []);
  assert.deepEqual(errors, {});
  assert.equal(input?.price, 450);
  assert.equal(input?.sku, "RI-1KG");
  assert.equal(validateProductForm(values(), []).input?.sku, null, "an empty SKU is none, not invented");
});

test("every invalid field gets its own message at once", () => {
  const { input, errors } = validateProductForm(
    values({ nameEn: " ", category: "", price: "abc", offerPrice: "9.00", stock: "", sku: "AB 12", shopRating: "7" }),
    []
  );
  assert.equal(input, null);
  assert.deepEqual(Object.keys(errors).sort(), ["category", "nameEn", "price", "shopRating", "sku", "stock"].sort());
});

test("the offer must be below the price; an emptied stock is an error, not 0", () => {
  assert.match(validateProductForm(values({ offerPrice: "4.50" }), []).errors.offerPrice ?? "", /lower than/);
  assert.ok(validateProductForm(values({ stock: "" }), []).errors.stock);
  assert.ok(validateProductForm(values({ stock: "2.5" }), []).errors.stock);
});

test("an edit sends only what changed; a stock change carries the stock the form was loaded with", () => {
  const unchanged = validateProductForm(values(), []).input!;
  assert.deepEqual(changedProductFields(product, unchanged), {});

  const renamed = validateProductForm(values({ nameNp: "नयाँ" }), []).input!;
  assert.deepEqual(changedProductFields(product, renamed), { nameNp: "नयाँ" }, "no stock, no expectedStock");

  const restocked = validateProductForm(values({ stock: "25", sku: "ri-1" }), []).input!;
  assert.deepEqual(changedProductFields(product, restocked), { stock: 25, expectedStock: 10, sku: "RI-1" });

  const cleared = changedProductFields({ ...product, sku: "OLD-1" }, validateProductForm(values(), []).input!);
  assert.deepEqual(cleared, { sku: null }, "clearing the SKU field sends null");
});

test("a stock reason is sent trimmed, and only together with a stock change", () => {
  const restocked = validateProductForm(values({ stock: "25" }), []).input!;
  assert.deepEqual(changedProductFields(product, restocked, "  Supplier delivery "), {
    stock: 25,
    expectedStock: 10,
    stockReason: "Supplier delivery",
  });
  assert.deepEqual(changedProductFields(product, restocked, "   "), { stock: 25, expectedStock: 10 }, "blank: none");

  const renamed = validateProductForm(values({ nameNp: "नयाँ" }), []).input!;
  assert.deepEqual(changedProductFields(product, renamed, "Recount"), { nameNp: "नयाँ" }, "no stock change, no reason");
  assert.deepEqual(changedProductFields(product, validateProductForm(values(), []).input!, "Recount"), {});
});

test("a stock reason over 200 characters is refused on the stock field", () => {
  assert.equal(stockReasonProblem("x".repeat(200)), undefined);
  assert.equal(stockReasonProblem("   "), undefined, "blank is allowed: the reason is optional");
  assert.match(stockReasonProblem("x".repeat(201)) ?? "", /200 characters/);
});

test("a stock conflict lands on the stock field with the current number", () => {
  const err = new ApiError(409, "STOCK_CHANGED", "The stock changed", { currentStock: 7 });
  const { fields, form } = productSaveErrors(err);
  assert.equal(form, "");
  assert.match(fields.stock ?? "", /It is now 7\./);
});

test("a taken SKU or English name, and validation details, land on their fields", () => {
  assert.deepEqual(
    productSaveErrors(new ApiError(409, "CONFLICT", "Taken", { sku: ["A product with this SKU already exists"] })).fields,
    { sku: "A product with this SKU already exists." }
  );
  assert.deepEqual(
    productSaveErrors(new ApiError(400, "VALIDATION_ERROR", "Invalid input", { offerPrice: ["Too high"], "images.0": ["Bad image"] }))
      .fields,
    { offerPrice: "Too high.", images: "Bad image." }
  );
});

test("other failures are one message for the whole form", () => {
  for (const err of [
    new ApiError(0, "NETWORK_ERROR", "Network error"),
    new ApiError(403, "FORBIDDEN", "Forbidden"),
    new ApiError(400, "VALIDATION_ERROR", "Invalid input", { _form: ["Send at least one field"] }),
    new Error("boom"),
  ]) {
    const { fields, form } = productSaveErrors(err);
    assert.deepEqual(fields, {}, String(err));
    assert.ok(form.length > 0, String(err));
  }
});

test("the purchase cost is optional and in euros; empty means unknown, never zero", () => {
  assert.equal(validateProductForm(values(), []).input?.costPrice, null);
  assert.equal(validateProductForm(values({ costPrice: " 2.40 " }), []).input?.costPrice, 240);
  for (const costPrice of ["abc", "0", "-1", "2.456"]) {
    assert.match(validateProductForm(values({ costPrice }), []).errors.costPrice ?? "", /purchase cost/i, costPrice);
  }
  // Unknown stays unknown: an edit that leaves the field empty sends nothing for it.
  assert.deepEqual(changedProductFields(product, validateProductForm(values(), []).input!), {});
  const priced = validateProductForm(values({ costPrice: "2.40" }), []).input!;
  assert.deepEqual(changedProductFields(product, priced), { costPrice: 240 });
  assert.deepEqual(changedProductFields({ ...product, costPrice: 240 }, validateProductForm(values(), []).input!), { costPrice: null }, "clearing it sends null");
});
