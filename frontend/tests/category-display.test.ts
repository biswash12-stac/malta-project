import assert from "node:assert/strict";
import { test } from "node:test";

import { categoryInitials, productCountLabel, matchUrlCategory } from "../lib/category-display.ts";

test("a card without a photo shows the category's initials", () => {
  assert.equal(categoryInitials("Beer, Wine & Spirits"), "BW");
  assert.equal(categoryInitials("Bathroom & Toilet Cleaning"), "BT");
  assert.equal(categoryInitials("Tea"), "T");
  assert.equal(categoryInitials("kitchen & dining"), "KD");
  assert.equal(categoryInitials("Ēco Snacks"), "ĒS");
});

test("the product count reads naturally and never guesses", () => {
  assert.equal(productCountLabel(12), "12 products");
  assert.equal(productCountLabel(1), "1 product");
  assert.equal(productCountLabel(0), "No products yet");
  assert.equal(productCountLabel(null), null);
});

test("a URL category matches by slug or name; an unknown one is null, not the whole catalogue", () => {
  const categories = [
    { slug: "rice-grains", name: "Rice & Grains" },
    { slug: "spices", name: "Spices" },
  ];
  assert.equal(matchUrlCategory("", categories), "", "no category asked: all products");
  assert.equal(matchUrlCategory("  ", categories), "");
  assert.equal(matchUrlCategory("spices", categories), "spices");
  assert.equal(matchUrlCategory(" SPICES ", categories), "spices", "case and spaces don't matter");
  assert.equal(matchUrlCategory("rice & grains", categories), "rice-grains", "older links use the name");
  assert.equal(matchUrlCategory("no-such-category", categories), null);
  assert.equal(matchUrlCategory("spices", []), null, "with no categories loaded nothing matches");
});
