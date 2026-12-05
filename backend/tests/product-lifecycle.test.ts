// Product lifecycle: permanent deletion (DELETE /admin/products/:id) is allowed only for an archived
// product that nothing historical refers to, after the admin types its exact name. Orders of any status
// and stock-history records block it (archive is the answer then). Images go through the safe removal
// queue, so a file another product or category still uses is never deleted.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { withShownPrices } from "./helpers/shown-prices.js";

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let adminCookie: string;
let customerCookie: string;
let categoryId: string;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;
let UploadTicketModel: any;
let runUploadCleanup: typeof import("../src/modules/uploads/upload-cleanup.js").runUploadCleanup;
let cloudinary: any;
let nextIp = 1;
let count = 0;

const api = async (
  method: string,
  path: string,
  { body, cookie }: { body?: unknown; cookie?: string } = {}
): Promise<{ status: number; body: any }> => {
  if (method === "POST" && path === "/orders") body = await withShownPrices(body);
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: {
      "x-forwarded-for": `10.${(nextIp >> 8) & 255}.${nextIp++ & 255}.1`,
      ...(body !== undefined && { "content-type": "application/json" }),
      ...(cookie && { cookie }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
};
const asAdmin = (method: string, path: string, body?: unknown) =>
  api(method, path, { body, cookie: adminCookie });
const register = async (email: string) => {
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${nextIp++ & 255}.1` },
    body: JSON.stringify({ username: "Test", email, password: "Password-123" }),
  });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};
const createProduct = async (overrides: Record<string, unknown> = {}) => {
  const res = await asAdmin("POST", "/products", {
    nameEn: `Lifecycle Rice ${++count}`,
    nameNp: "चामल",
    price: 1500,
    unit: "1 kg",
    stock: 30,
    category: categoryId,
    ...overrides,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.product as { _id: string; nameEn: string; slug: string };
};
let buyers = 0;
const order = async (productId: string) => {
  const cookie = buyers++ === 0 ? customerCookie : await register(`buyer${buyers}@example.com`);
  const res = await api("POST", "/orders", {
    cookie,
    body: {
      items: [{ productId, qty: 2 }],
      delivery: {
        name: "Sita",
        phone: "+356 7912 3456",
        address: "12 Triq il-Kbira",
        locality: "Birkirkara",
      },
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.order._id as string;
};
const archive = async (id: string) =>
  assert.equal((await asAdmin("POST", `/admin/products/${id}/archive`)).status, 200);
const remove = (id: string, confirmName: unknown, cookie = adminCookie) =>
  api("DELETE", `/admin/products/${id}`, { cookie, body: { confirmName } });

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("test");
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  process.env.TRUST_PROXY_HOPS = "1";
  // Placeholder Cloudinary settings, so the upload cleanup runs (it does nothing when Cloudinary isn't
  // configured). Nothing reaches Cloudinary: the test mocks cloudinary.destroy. Without these the
  // result depended on backend/.env, which CI doesn't have.
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
  const { app } = await import("../src/app.js");
  const { connectDB } = await import("../src/config/db.js");
  const { UserModel } = await import("../src/modules/users/user.model.js");
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ OrderModel } = await import("../src/modules/orders/order.model.js"));
  ({ UploadTicketModel } = await import("../src/modules/uploads/upload-ticket.model.js"));
  ({ runUploadCleanup } = await import("../src/modules/uploads/upload-cleanup.js"));
  ({ cloudinary } = await import("../src/modules/uploads/upload.service.js"));
  await connectDB();
  await ProductModel.syncIndexes();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  customerCookie = await register("customer@example.com");
  adminCookie = await register("admin@example.com");
  await UserModel.updateOne({ email: "admin@example.com" }, { role: "admin" });
  categoryId = String((await CategoryModel.create({ name: "Rice", slug: "rice" }))._id);
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("permanent deletion is admin-only", async () => {
  const product = await createProduct();
  await archive(product._id);
  assert.equal(
    (
      await api("DELETE", `/admin/products/${product._id}`, {
        body: { confirmName: product.nameEn },
      })
    ).status,
    401
  );
  assert.equal((await remove(product._id, product.nameEn, customerCookie)).status, 403);
  assert.ok(await ProductModel.exists({ _id: product._id }), "still there");
});

// Owner decision 2026-12-04: an active product may be deleted too, under the same history checks.
test("an active product with no history can be deleted permanently, without archiving first", async () => {
  const product = await createProduct();
  const res = await remove(product._id, product.nameEn);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await ProductModel.exists({ _id: product._id }), null);
});

test("an active product with an order is refused just like an archived one", async () => {
  const product = await createProduct();
  await order(product._id);
  const res = await remove(product._id, product.nameEn);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "PRODUCT_HAS_HISTORY");
  assert.ok(await ProductModel.exists({ _id: product._id }));
});

test("archiving still works and is undone by unarchiving", async () => {
  const product = await createProduct();
  await archive(product._id);
  assert.equal(
    (await asAdmin("GET", `/products/${product.slug}`)).status,
    404,
    "archived: out of the shop"
  );
  assert.equal((await asAdmin("POST", `/admin/products/${product._id}/restore`)).status, 200);
  assert.ok(await ProductModel.exists({ _id: product._id, deletedAt: null }));
});

test("the admin must type the product's exact name; then an unreferenced archived product is deleted", async () => {
  const product = await createProduct();
  await archive(product._id);
  for (const confirmName of ["", "lifecycle rice", `${product.nameEn} `, "Something else", 42]) {
    const res = await remove(product._id, confirmName);
    assert.equal(res.status, 400, JSON.stringify(confirmName));
  }
  assert.ok(
    await ProductModel.exists({ _id: product._id }),
    "a wrong confirmation deletes nothing"
  );
  const res = await remove(product._id, product.nameEn);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await ProductModel.exists({ _id: product._id }), null);
  assert.equal((await asAdmin("GET", `/admin/products/${product._id}`)).status, 404);
  assert.equal(
    (await remove(product._id, product.nameEn)).status,
    404,
    "deleting twice: not found"
  );
});

test("a product in any order, even a cancelled or archived one, is never deleted; history stays readable", async () => {
  const product = await createProduct();
  const orderId = await order(product._id);
  assert.equal(
    (await asAdmin("PATCH", `/admin/orders/${orderId}/status`, { status: "cancelled" })).status,
    200
  );
  assert.equal((await asAdmin("POST", `/admin/orders/${orderId}/archive`)).status, 200);
  await archive(product._id);
  const res = await remove(product._id, product.nameEn);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "PRODUCT_HAS_HISTORY");
  assert.match(res.body.error.message, /archived/i, "tells the admin to keep it archived");
  assert.ok(await ProductModel.exists({ _id: product._id }));
  const adminOrder = await asAdmin("GET", `/admin/orders/${orderId}`);
  assert.equal(adminOrder.body.data.order.items[0].nameSnapshot, product.nameEn);
});

test("a delivered sale keeps its product, and archiving it leaves the analytics unchanged", async () => {
  const product = await createProduct({ costPrice: 900 });
  const orderId = await order(product._id);
  for (const status of ["confirmed", "packed", "out_for_delivery", "delivered"]) {
    assert.equal(
      (await asAdmin("PATCH", `/admin/orders/${orderId}/status`, { status })).status,
      200
    );
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Malta" }).format(new Date());
  const before = (await asAdmin("GET", `/admin/analytics?from=${today}&to=${today}`)).body.data;
  await archive(product._id);
  const after = (await asAdmin("GET", `/admin/analytics?from=${today}&to=${today}`)).body.data;
  assert.deepEqual(after.summary, before.summary, "archiving changes no figure");
  assert.ok(after.products.some((p: { name: string }) => p.name === product.nameEn));
  assert.equal((await remove(product._id, product.nameEn)).body.error.code, "PRODUCT_HAS_HISTORY");
});

test("a product with stock history is never deleted", async () => {
  const product = await createProduct();
  assert.equal(
    (
      await asAdmin("PATCH", `/products/${product._id}`, {
        stock: 31,
        expectedStock: 30,
        stockReason: "Recount",
      })
    ).status,
    200
  );
  await archive(product._id);
  const res = await remove(product._id, product.nameEn);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "PRODUCT_HAS_HISTORY");
});

test("deleting queues its images; a file another product still uses is kept by the cleanup", async () => {
  const shared = {
    url: "https://res.cloudinary.com/demo/image/upload/products/shared-file.webp",
    publicId: "products/shared-file",
  };
  const own = {
    url: "https://res.cloudinary.com/demo/image/upload/products/own-file.webp",
    publicId: "products/own-file",
  };
  const keeper = await createProduct();
  const doomed = await createProduct();
  // Images written directly: the API checks new images with Cloudinary, which tests don't reach.
  await ProductModel.updateOne({ _id: keeper._id }, { images: [shared] });
  await ProductModel.updateOne({ _id: doomed._id }, { images: [shared, own] });
  await archive(doomed._id);
  assert.equal((await remove(doomed._id, doomed.nameEn)).status, 200);

  const tickets = await UploadTicketModel.find({
    publicId: { $in: [shared.publicId, own.publicId] },
  }).lean();
  assert.deepEqual(
    tickets.map((t: { publicId: string; reason: string }) => `${t.publicId}:${t.reason}`).sort(),
    ["products/own-file:removed", "products/shared-file:removed"]
  );

  const destroyed: string[] = [];
  const destroy = mock.method(cloudinary, "destroy", async (publicId: string) => {
    destroyed.push(publicId);
    return { result: "ok" };
  });
  try {
    await runUploadCleanup({ now: new Date(Date.now() + 60 * 60 * 1000) });
  } finally {
    destroy.mock.restore();
  }
  assert.deepEqual(
    destroyed,
    ["products/own-file"],
    "the shared file stays: the other product uses it"
  );
  assert.deepEqual(
    (await ProductModel.findById(keeper._id).lean())?.images.map((i) => i.publicId),
    [shared.publicId]
  );
});

test("deleting checks the id and the body", async () => {
  assert.equal((await remove("not-an-id", "x")).status, 400);
  assert.equal((await remove(String(new mongoose.Types.ObjectId()), "x")).status, 404);
  const product = await createProduct();
  await archive(product._id);
  const extra = await api("DELETE", `/admin/products/${product._id}`, {
    cookie: adminCookie,
    body: { confirmName: product.nameEn, all: true },
  });
  assert.equal(extra.status, 400, "strict body: no bulk or extra options");
  assert.ok(await ProductModel.exists({ _id: product._id }));
});
