import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { centsToEuroInput, eurosToCents, parseWholeNumber } from "../lib/money.ts";

test("stock input: only plain whole numbers; an empty field is not 0", () => {
  assert.equal(parseWholeNumber("25"), 25);
  assert.equal(parseWholeNumber(" 0 "), 0);
  assert.equal(parseWholeNumber("007"), 7);
  for (const bad of ["", "   ", "-1", "2.5", "1e2", "0x10", "12abc", "Infinity", "1,000"]) {
    assert.equal(parseWholeNumber(bad), null, JSON.stringify(bad));
  }
});
import { uploadProductImage } from "../lib/upload.ts";
import type { UploadSignature } from "../types/product.ts";

describe("euro amounts typed by the admin", () => {
  test("whole euros and up to two decimals become integer cents", () => {
    assert.equal(eurosToCents("12"), 1200);
    assert.equal(eurosToCents("12.5"), 1250);
    assert.equal(eurosToCents(" 0.99 "), 99);
    assert.equal(eurosToCents("1,25"), 125); // a comma decimal, as typed in Malta
    assert.equal(eurosToCents("19.99"), 1999); // no floating-point drift
  });

  test("anything else is refused instead of rounded", () => {
    for (const value of ["", "abc", "1.999", "-5", "1e3", "12.", ".5x", "1 000"]) {
      assert.equal(eurosToCents(value), null, value);
    }
  });

  test("cents show as an editable euro amount", () => {
    assert.equal(centsToEuroInput(1250), "12.50");
    assert.equal(centsToEuroInput(99), "0.99");
    assert.equal(centsToEuroInput(null), "");
  });
});

describe("product image upload", () => {
  const signature: UploadSignature = {
    uploadUrl: "https://api.cloudinary.com/v1_1/demo/image/upload",
    apiKey: "key",
    timestamp: 1794590000,
    publicId: "products/abc-123",
    overwrite: false,
    allowedFormats: "jpg,jpeg,png,webp",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    maxFileBytes: 5 * 1024 * 1024,
    signature: "sig",
  };
  const file = (type: string, size = 1000) => new File([new Uint8Array(size)], "photo", { type });

  test("posts the signed fields to Cloudinary without cookies, and returns { url, publicId }", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const image = await uploadProductImage(file("image/jpeg"), {
      getSignature: async () => signature,
      fetchImpl: (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return new Response(
          JSON.stringify({ secure_url: "https://res.cloudinary.com/demo/image/upload/v1/products/abc-123.jpg", public_id: "products/abc-123" }),
          { status: 200 }
        );
      }) as typeof fetch,
    });

    assert.deepEqual(image, { url: "https://res.cloudinary.com/demo/image/upload/v1/products/abc-123.jpg", publicId: "products/abc-123" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, signature.uploadUrl);
    assert.equal(calls[0].init.credentials, "omit");
    const body = calls[0].init.body as FormData;
    assert.equal(body.get("api_key"), "key");
    assert.equal(body.get("timestamp"), "1794590000");
    assert.equal(body.get("public_id"), "products/abc-123");
    assert.equal(body.get("overwrite"), "false");
    assert.equal(body.get("allowed_formats"), "jpg,jpeg,png,webp");
    assert.equal(body.get("signature"), "sig");
    assert.ok(body.get("file") instanceof File);
  });

  test("refuses a file the signature doesn't allow, before uploading", async () => {
    let uploads = 0;
    const deps = {
      getSignature: async () => signature,
      fetchImpl: (async () => {
        uploads++;
        return new Response("{}");
      }) as unknown as typeof fetch,
    };
    await assert.rejects(uploadProductImage(file("image/gif"), deps), /JPG, PNG or WebP/);
    await assert.rejects(uploadProductImage(file("image/png", signature.maxFileBytes + 1), deps), /5 MB/);
    assert.equal(uploads, 0);
  });

  test("refuses an obviously wrong file before asking for a signature (no wasted request)", async () => {
    let signatures = 0;
    const deps = {
      getSignature: async () => {
        signatures++;
        return signature;
      },
      fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch,
    };
    await assert.rejects(uploadProductImage(file("image/gif"), deps), /JPG, PNG or WebP/);
    await assert.rejects(uploadProductImage(file("image/png", 5 * 1024 * 1024 + 1), deps), /5 MB/);
    await assert.rejects(uploadProductImage(file("image/png", 0), deps), /empty/);
    assert.equal(signatures, 0, "the server is only asked once the file passes the local check");
  });

  test("the signature's limits still decide: a stricter server limit refuses a file the local check allowed", async () => {
    const deps = {
      getSignature: async () => ({ ...signature, allowedMimeTypes: ["image/jpeg"], maxFileBytes: 2000 }),
      fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch,
    };
    await assert.rejects(uploadProductImage(file("image/png"), deps), /JPG image/);
    await assert.rejects(uploadProductImage(file("image/jpeg", 3000), deps), /at most/);
  });

  test("never sends the file anywhere but Cloudinary", async () => {
    let uploads = 0;
    await assert.rejects(
      uploadProductImage(file("image/png"), {
        getSignature: async () => ({ ...signature, uploadUrl: "https://evil.example/upload" }),
        fetchImpl: (async () => {
          uploads++;
          return new Response("{}");
        }) as unknown as typeof fetch,
      }),
      /upload address/
    );
    assert.equal(uploads, 0);
  });

  test("a Cloudinary error or an unexpected answer is reported", async () => {
    const upload = (response: Response) =>
      uploadProductImage(file("image/png"), {
        getSignature: async () => signature,
        fetchImpl: (async () => response) as unknown as typeof fetch,
      });
    await assert.rejects(upload(new Response(JSON.stringify({ error: { message: "Invalid signature" } }), { status: 401 })), /Invalid signature/);
    await assert.rejects(upload(new Response(JSON.stringify({ secure_url: "x", public_id: "products/other" }), { status: 200 })), /unexpected/);
  });
});
