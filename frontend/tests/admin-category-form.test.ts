import assert from "node:assert/strict";
import { test } from "node:test";

import { categoryChanges } from "../lib/admin-category-form.ts";
import type { AdminCategory } from "../types/category.ts";

const image = (id: string) => ({
  url: `https://res.cloudinary.com/demo/image/upload/v1/categories/${id}.jpg`,
  publicId: `categories/${id}`,
});
const fruits: AdminCategory = { _id: "c1", name: "Fruits", slug: "fruits", isActive: true, image: image("old") };

test("nothing changed sends nothing", () => {
  assert.deepEqual(categoryChanges(fruits, { name: "Fruits", isActive: true, image: image("old") }), {});
});

test("a new image replaces the old one; removing it sends null", () => {
  assert.deepEqual(categoryChanges(fruits, { name: "Fruits", isActive: true, image: image("new") }), { image: image("new") });
  assert.deepEqual(categoryChanges(fruits, { name: "Fruits", isActive: true, image: null }), { image: null });
});

test("a category without an image: adding one sends it; leaving it empty sends nothing", () => {
  const plain: AdminCategory = { ...fruits, image: undefined };
  assert.deepEqual(categoryChanges(plain, { name: "Fruits", isActive: true, image: null }), {});
  assert.deepEqual(categoryChanges(plain, { name: "Fruits", isActive: true, image: image("first") }), { image: image("first") });
});

test("name and visibility changes are sent alongside", () => {
  assert.deepEqual(categoryChanges(fruits, { name: "Fresh Fruits", isActive: false, image: image("old") }), {
    name: "Fresh Fruits",
    isActive: false,
  });
});
