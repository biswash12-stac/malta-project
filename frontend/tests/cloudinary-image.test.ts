import assert from "node:assert/strict";
import { test } from "node:test";

import { cloudinaryLoader, isProductImageUrl, resizedImageUrl, resizedSrcSet } from "../lib/cloudinary-image.ts";

const original = "https://res.cloudinary.com/malta-dev/image/upload/v1794590000/products/7f3c2a10-aaaa-4bbb-8ccc-1234567890ab.jpg";

test("a product image gets f_auto,q_auto and a width limit, keeping its version and id", () => {
  assert.equal(
    resizedImageUrl(original, 400),
    "https://res.cloudinary.com/malta-dev/image/upload/f_auto,q_auto,c_limit,w_400/v1794590000/products/7f3c2a10-aaaa-4bbb-8ccc-1234567890ab.jpg"
  );
  // Without a version segment, and the other allowed extensions.
  assert.equal(
    resizedImageUrl("https://res.cloudinary.com/demo/image/upload/products/abc_1.webp", 96),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_96/products/abc_1.webp"
  );
});

test("widths are whole numbers between 16 and 2000", () => {
  assert.match(resizedImageUrl(original, 5), /w_16\//);
  assert.match(resizedImageUrl(original, 99999), /w_2000\//);
  assert.match(resizedImageUrl(original, 250.6), /w_251\//);
  assert.equal(resizedImageUrl(original, Number.NaN), original);
});

test("anything that isn't exactly a stored product image URL is returned unchanged", () => {
  for (const url of [
    "https://evil.example/image/upload/products/abc.jpg",
    "http://res.cloudinary.com/demo/image/upload/products/abc.jpg", // not https
    "https://res.cloudinary.com/demo/image/upload/w_10/products/abc.jpg", // already transformed
    "https://res.cloudinary.com/demo/image/upload/other/abc.jpg", // another folder
    "https://res.cloudinary.com/demo/image/upload/products/abc.gif", // another format
    "https://res.cloudinary.com/demo/image/upload/products/abc.jpg?x=1", // query
    "https://res.cloudinary.com/demo/video/upload/products/abc.jpg",
    "/images/heroSlider1.png",
    "",
  ]) {
    assert.equal(resizedImageUrl(url, 400), url, url);
    assert.equal(isProductImageUrl(url), false, url);
    assert.equal(resizedSrcSet(url, 200), undefined, url);
  }
});

test("srcset offers the 1× and 2× widths from the shared set", () => {
  assert.equal(
    resizedSrcSet(original, 200),
    `${resizedImageUrl(original, 200)} 200w, ${resizedImageUrl(original, 400)} 400w`
  );
  assert.equal(resizedSrcSet(original, 48), `${resizedImageUrl(original, 96)} 96w`, "48 px: 96 covers both");
  assert.equal(resizedSrcSet(original, 1600), `${resizedImageUrl(original, 1200)} 1200w`, "capped at the largest width");
});

test("cloudinaryLoader (next/image) asks Cloudinary for the requested width", () => {
  assert.equal(
    cloudinaryLoader({ src: original, width: 640, quality: 75 }),
    "https://res.cloudinary.com/malta-dev/image/upload/f_auto,q_auto,c_limit,w_640/v1794590000/products/7f3c2a10-aaaa-4bbb-8ccc-1234567890ab.jpg"
  );
});

test("cloudinaryLoader handles the WebP product images the shop now uploads", () => {
  const webp = "https://res.cloudinary.com/malta-dev/image/upload/v1/products/abc-123.webp";
  assert.equal(cloudinaryLoader({ src: webp, width: 256 }), "https://res.cloudinary.com/malta-dev/image/upload/f_auto,q_auto,c_limit,w_256/v1/products/abc-123.webp");
});

test("cloudinaryLoader leaves any other address unchanged", () => {
  assert.equal(cloudinaryLoader({ src: "https://example.com/a.jpg", width: 640 }), "https://example.com/a.jpg");
});
