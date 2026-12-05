// Category images on the existing signed-upload pipeline: signatures for the categories/ folder, the
// same Cloudinary checks as product images, and the same queue-then-clean-up rules. Category and product
// image references stay apart (each only accepts its own folder), and the cleanup keeps any image a
// product or a category uses.
import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";
import { startAuthApp } from "./auth-test-app.js";

const CLOUD = "test-cloud";
const MAX_BYTES = 5 * 1024 * 1024;

let t: Awaited<ReturnType<typeof startAuthApp>>;
let cloudinary: typeof import("../src/modules/uploads/upload.service.js").cloudinary;
let UploadTicketModel: typeof import("../src/modules/uploads/upload-ticket.model.js").UploadTicketModel;
let CategoryModel: typeof import("../src/modules/categories/category.model.js").CategoryModel;
let admin: InstanceType<Awaited<ReturnType<typeof startAuthApp>>["Client"]>;
let customer: InstanceType<Awaited<ReturnType<typeof startAuthApp>>["Client"]>;
let destroyed: string[] = [];
let mocks: { mock: { restore: () => void } }[] = [];
let count = 0;

type StoredImage = { bytes: number; format: string; width?: number; height?: number };
let stored = new Map<string, StoredImage | null>();
const fakeGetImage = async (publicId: string) => {
  if (!stored.has(publicId)) return { bytes: 100_000, format: "jpg", width: 800, height: 800 };
  const record = stored.get(publicId)!;
  return record && { width: 800, height: 800, ...record };
};

const categoryImage = (name: string) => ({
  url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1700000000/categories/${name}.jpg`,
  publicId: `categories/${name}`,
});
const productImage = (name: string) => ({
  url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1700000000/products/${name}.jpg`,
  publicId: `products/${name}`,
});

const createCategory = (body: Record<string, unknown> = {}) =>
  admin.post("/categories", { name: `Category ${++count}`, ...body });
const patchCategory = (id: string, body: Record<string, unknown>) =>
  admin.request("PATCH", `/categories/${id}`, body);
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const cleanupAt = async (minutesFromNow: number) => {
  const { runUploadCleanup } = await import("../src/modules/uploads/upload-cleanup.js");
  const result = await runUploadCleanup({ now: new Date(Date.now() + minutesFromNow * 60 * 1000) });
  await settle();
  return result;
};

before(async () => {
  process.env.CLOUDINARY_CLOUD_NAME = CLOUD;
  process.env.CLOUDINARY_API_KEY = "test-api-key";
  process.env.CLOUDINARY_API_SECRET = "test-api-secret-never-sent";
  t = await startAuthApp();
  ({ cloudinary } = await import("../src/modules/uploads/upload.service.js"));
  ({ UploadTicketModel } = await import("../src/modules/uploads/upload-ticket.model.js"));
  ({ CategoryModel } = await import("../src/modules/categories/category.model.js"));
  mocks = [
    mock.method(cloudinary, "destroy", async (publicId: string) => {
      destroyed.push(publicId);
    }) as never,
    mock.method(cloudinary, "getImage", fakeGetImage) as never,
  ];
  admin = new t.Client();
  await admin.register("admin@shop.test");
  await t.UserModel.updateOne({ email: "admin@shop.test" }, { role: "admin" });
  customer = new t.Client();
  await customer.register("customer@shop.test");
});

beforeEach(async () => {
  destroyed = [];
  stored = new Map();
  await UploadTicketModel.deleteMany({});
  await t.UserModel.db.collection("joblocks").deleteMany({});
});

after(async () => {
  for (const m of mocks) m.mock.restore();
  await t.stop();
});

test("a category signature names a file in categories/; without a purpose it stays products/", async () => {
  const category = await admin.post("/admin/uploads/signature", { purpose: "category" });
  assert.equal(category.status, 200);
  assert.match(category.body.data.publicId, /^categories\/[0-9a-f-]{36}$/);
  const product = await admin.post("/admin/uploads/signature");
  assert.match(product.body.data.publicId, /^products\/[0-9a-f-]{36}$/);
  const explicit = await admin.post("/admin/uploads/signature", { purpose: "product" });
  assert.match(explicit.body.data.publicId, /^products\//);
  assert.equal(await UploadTicketModel.countDocuments(), 3, "each signature records a ticket");
});

test("only admins get signatures, and only for a known purpose", async () => {
  assert.equal(
    (await new t.Client().post("/admin/uploads/signature", { purpose: "category" })).status,
    401
  );
  assert.equal(
    (await customer.post("/admin/uploads/signature", { purpose: "category" })).status,
    403
  );
  assert.equal((await admin.post("/admin/uploads/signature", { purpose: "avatar" })).status, 400);
  assert.equal(
    (await admin.post("/admin/uploads/signature", { purpose: "category", folder: "x" })).status,
    400
  );
});

test("a category is created with an image; the public list shows only its url", async () => {
  const res = await createCategory({ image: categoryImage("fresh-fruit") });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.deepEqual(res.body.data.category.image, categoryImage("fresh-fruit"));

  const pub = await new t.Client().get("/categories?limit=50");
  const listed = pub.body.data.items.find(
    (c: { _id: string }) => c._id === res.body.data.category._id
  );
  assert.deepEqual(listed.image, { url: categoryImage("fresh-fruit").url }, "no publicId publicly");

  const adminList = await admin.get("/admin/categories?limit=50");
  const own = adminList.body.data.items.find(
    (c: { _id: string }) => c._id === res.body.data.category._id
  );
  assert.deepEqual(own.image, categoryImage("fresh-fruit"));
});

test("a category without an image stays valid, and lists without an image field", async () => {
  const res = await createCategory();
  assert.equal(res.status, 201);
  assert.equal(res.body.data.category.image, undefined);
  const pub = await new t.Client().get("/categories?limit=50");
  const listed = pub.body.data.items.find(
    (c: { _id: string }) => c._id === res.body.data.category._id
  );
  assert.equal("image" in listed, false);
});

test("category and product image references stay apart: each refuses the other's folder", async () => {
  const wrongForCategory = await createCategory({ image: productImage("some-product") });
  assert.equal(wrongForCategory.status, 400);
  assert.ok(wrongForCategory.body.error.details.image);

  const category = (await createCategory()).body.data.category;
  const wrongForProduct = await admin.post("/products", {
    nameEn: `Item ${++count}`,
    nameNp: "सामान",
    price: 1000,
    unit: "1 kg",
    stock: 5,
    category: category._id,
    images: [categoryImage("not-a-product-image")],
  });
  assert.equal(wrongForProduct.status, 400);
  assert.ok(wrongForProduct.body.error.details.images);
});

test("a new category image gets the same Cloudinary checks; a rejected one is queued, not kept", async () => {
  stored.set("categories/too-heavy", { bytes: MAX_BYTES + 1, format: "jpg" });
  stored.set("categories/too-wide", { bytes: 1000, format: "jpg", width: 6001, height: 10 });
  stored.set("categories/animated", { bytes: 1000, format: "gif" });
  stored.set("categories/missing", null);
  for (const [name, reason] of [
    ["too-heavy", /5 MB/],
    ["too-wide", /6000 × 6000 pixels/],
    ["animated", /JPG, PNG or WebP/],
    ["missing", /not found/],
  ] as const) {
    const res = await createCategory({ image: categoryImage(name) });
    assert.equal(res.status, 400, name);
    assert.match(res.body.error.details.image[0], reason, name);
  }
  assert.equal(
    await CategoryModel.countDocuments({ "image.publicId": /^categories\/(too|anim|miss)/ }),
    0
  );
  await cleanupAt(16);
  assert.deepEqual(destroyed.sort(), [
    "categories/animated",
    "categories/too-heavy",
    "categories/too-wide",
  ]);
});

test("replacing a category image queues only the old file; it's deleted after the grace period, not before", async () => {
  const id = (await createCategory({ image: categoryImage("old-cover") })).body.data.category._id;
  const replaced = await patchCategory(id, { image: categoryImage("new-cover") });
  assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
  assert.deepEqual(replaced.body.data.category.image, categoryImage("new-cover"));

  const ticket = await UploadTicketModel.findOne({ publicId: "categories/old-cover" }).lean();
  assert.equal(ticket?.reason, "removed");
  await cleanupAt(5);
  assert.deepEqual(destroyed, [], "not deleted inside the 15-minute grace period");
  await cleanupAt(16);
  assert.deepEqual(
    destroyed,
    ["categories/old-cover"],
    "exactly the replaced file, never the new one"
  );
});

test("removing a category image (null) clears the field and deletes only that file, after the grace period", async () => {
  const id = (await createCategory({ image: categoryImage("to-remove") })).body.data.category._id;
  const removed = await patchCategory(id, { image: null });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.category.image, undefined);
  const stored = await CategoryModel.findById(id).lean();
  assert.equal(stored?.image, undefined, "the field is removed, not left empty");
  await cleanupAt(16);
  assert.deepEqual(destroyed, ["categories/to-remove"]);
});

test("the cleanup keeps a saved category image when its 24-hour upload ticket comes due", async () => {
  const signature = await admin.post("/admin/uploads/signature", { purpose: "category" });
  const publicId = signature.body.data.publicId as string;
  const image = {
    url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/${publicId}.png`,
    publicId,
  };
  assert.equal((await createCategory({ image })).status, 201);
  const result = await cleanupAt(25 * 60);
  assert.deepEqual(destroyed, [], "a category uses it, so the file stays");
  assert.equal(result.inUse, 1);
  assert.equal(await UploadTicketModel.countDocuments({ publicId }), 0, "only the ticket goes");
});

test("an abandoned category upload (never saved) is deleted after 24 hours, and nothing else", async () => {
  const signature = await admin.post("/admin/uploads/signature", { purpose: "category" });
  await cleanupAt(60);
  assert.deepEqual(destroyed, [], "not before 24 hours");
  await cleanupAt(25 * 60);
  assert.deepEqual(destroyed, [signature.body.data.publicId]);
});

test("changing category images never deletes a product's images", async () => {
  const category = (await createCategory({ image: categoryImage("cat-a") })).body.data.category;
  const product = await admin.post("/products", {
    nameEn: `Item ${++count}`,
    nameNp: "सामान",
    price: 1000,
    unit: "1 kg",
    stock: 5,
    category: category._id,
    images: [productImage("product-photo")],
  });
  assert.equal(product.status, 201);
  await patchCategory(category._id, { image: categoryImage("cat-b") });
  await patchCategory(category._id, { image: null });
  await cleanupAt(16);
  assert.deepEqual(destroyed.sort(), ["categories/cat-a", "categories/cat-b"]);
  assert.ok(!destroyed.includes("products/product-photo"));
});

test("a failed save keeps the old image: queued first, but still in use, so the cleanup keeps it", async () => {
  const taken = (await createCategory()).body.data.category;
  const id = (await createCategory({ image: categoryImage("keep-me") })).body.data.category._id;
  // Renaming onto an existing name fails (409) after the old image was queued.
  const failed = await patchCategory(id, { name: taken.name, image: categoryImage("never-saved") });
  assert.equal(failed.status, 409);
  assert.deepEqual((await CategoryModel.findById(id).lean())?.image, categoryImage("keep-me"));
  await cleanupAt(16);
  assert.ok(!destroyed.includes("categories/keep-me"), "still on the category, so it stays");
});

test("if Cloudinary can't be reached, a new category image is refused with a 503 and nothing changes", async () => {
  const id = (await createCategory({ image: categoryImage("stable") })).body.data.category._id;
  mocks[1].mock.restore();
  mocks[1] = mock.method(cloudinary, "getImage", async () => {
    throw new Error("timeout");
  }) as never;
  try {
    const res = await patchCategory(id, { image: categoryImage("unreachable") });
    assert.equal(res.status, 503);
  } finally {
    mocks[1].mock.restore();
    mocks[1] = mock.method(cloudinary, "getImage", fakeGetImage) as never;
  }
  assert.deepEqual((await CategoryModel.findById(id).lean())?.image, categoryImage("stable"));
  assert.equal(
    await UploadTicketModel.countDocuments({ publicId: "categories/stable" }),
    0,
    "nothing queued"
  );
});

test("customers can't set or change category images", async () => {
  const id = (await createCategory()).body.data.category._id;
  assert.equal(
    (await customer.request("PATCH", `/categories/${id}`, { image: categoryImage("x") })).status,
    403
  );
  assert.equal(
    (await customer.post("/categories", { name: "Hack", image: categoryImage("y") })).status,
    403
  );
});
