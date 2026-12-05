// Permanent category deletion (DELETE /admin/categories/:id, { confirmName }): only a category no product
// refers to (active, hidden or archived), after the admin types its exact name. Products are never moved,
// detached or deleted. A product saved into the category at the same moment makes the deletion undo
// itself; a product save into a category deleted at the same moment undoes the product. The schema has
// no category hierarchy, so there are no subcategories to check.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let adminCookie: string;
let customerCookie: string;
let CategoryModel: typeof import("../src/modules/categories/category.model.js").CategoryModel;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let UploadTicketModel: any;
let nextIp = 1;
let count = 0;

const api = async (
  method: string,
  path: string,
  { body, cookie }: { body?: unknown; cookie?: string } = {}
): Promise<{ status: number; body: any }> => {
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
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};
const category = async (name = `Shelf ${++count}`) => {
  const c = await CategoryModel.create({ name, slug: `shelf-${count}-${Date.now()}` });
  return { id: String(c._id), name: c.name };
};
const remove = (id: string, confirmName: unknown, cookie = adminCookie) =>
  api("DELETE", `/admin/categories/${id}`, { cookie, body: { confirmName } });

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("test");
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  process.env.TRUST_PROXY_HOPS = "1";
  const { app } = await import("../src/app.js");
  const { connectDB } = await import("../src/config/db.js");
  const { UserModel } = await import("../src/modules/users/user.model.js");
  ({ CategoryModel } = await import("../src/modules/categories/category.model.js"));
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ UploadTicketModel } = await import("../src/modules/uploads/upload-ticket.model.js"));
  await connectDB();
  await ProductModel.syncIndexes();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  customerCookie = await register("customer@example.com");
  adminCookie = await register("admin@example.com");
  await UserModel.updateOne({ email: "admin@example.com" }, { role: "admin" });
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("permanent category deletion is admin-only", async () => {
  const c = await category();
  assert.equal(
    (await api("DELETE", `/admin/categories/${c.id}`, { body: { confirmName: c.name } })).status,
    401
  );
  assert.equal((await remove(c.id, c.name, customerCookie)).status, 403);
  assert.ok(await CategoryModel.exists({ _id: c.id }));
});

test("an empty category is deleted after its exact name is typed; its image is queued, never deleted here", async () => {
  const c = await category();
  await CategoryModel.updateOne(
    { _id: c.id },
    {
      image: {
        url: "https://res.cloudinary.com/demo/image/upload/categories/shelf.webp",
        publicId: "categories/shelf",
      },
    }
  );
  for (const confirmName of ["", c.name.toLowerCase(), `${c.name} `, 7]) {
    assert.equal((await remove(c.id, confirmName)).status, 400, JSON.stringify(confirmName));
  }
  assert.ok(await CategoryModel.exists({ _id: c.id }), "a wrong confirmation deletes nothing");
  const res = await remove(c.id, c.name);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await CategoryModel.exists({ _id: c.id }), null);
  const ticket = await UploadTicketModel.findOne({ publicId: "categories/shelf" }).lean();
  assert.equal(ticket?.reason, "removed", "the image goes through the safe removal queue");
  assert.equal((await remove(c.id, c.name)).status, 404);
});

test("a category with products is never deleted, whatever their state; the products are untouched", async () => {
  for (const state of ["active", "hidden", "archived"]) {
    const c = await category();
    const publicId = `categories/kept-${state}-${count}`;
    await CategoryModel.updateOne(
      { _id: c.id },
      { image: { url: `https://res.cloudinary.com/demo/image/upload/${publicId}.webp`, publicId } }
    );
    const created = await asAdmin("POST", "/products", {
      nameEn: `Kept ${state} ${count}`,
      nameNp: "x",
      price: 900,
      unit: "1 kg",
      stock: 3,
      category: c.id,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const productId = created.body.data.product._id;
    if (state === "hidden") await asAdmin("PATCH", `/products/${productId}`, { isActive: false });
    if (state === "archived") await asAdmin("POST", `/admin/products/${productId}/archive`);
    const before = await ProductModel.findById(productId).lean();

    const res = await remove(c.id, c.name);
    assert.equal(res.status, 409, state);
    assert.equal(res.body.error.code, "CATEGORY_HAS_PRODUCTS");
    assert.match(res.body.error.message, /1 product/);
    assert.ok(await CategoryModel.exists({ _id: c.id }), `${state}: the category stays`);
    assert.deepEqual(
      await ProductModel.findById(productId).lean(),
      before,
      `${state}: the product is unchanged`
    );
    assert.equal(
      await UploadTicketModel.exists({ publicId }),
      null,
      `${state}: a refused deletion queues nothing (the image stays)`
    );
  }
});

test("a product saved into the category at the same moment makes the deletion undo itself", async () => {
  const c = await category();
  const original = await CategoryModel.findById(c.id).lean();
  // Simulates the race: the in-transaction count (the first one) misses a product that another admin's
  // save lands right then; the re-check after the delete (a later count) runs for real.
  let intercepted = false;
  const realCount = ProductModel.countDocuments.bind(ProductModel) as (
    ...args: unknown[]
  ) => unknown;
  const countDocuments = mock.method(ProductModel, "countDocuments", function (...args: unknown[]) {
    const filter = args[0] as { category?: unknown };
    if (!intercepted && filter && String(filter.category) === c.id) {
      intercepted = true;
      const landed = ProductModel.collection.insertOne({
        nameEn: "Racing Product",
        slug: `racing-${Date.now()}`,
        category: new mongoose.Types.ObjectId(c.id),
        price: 100,
        isActive: true,
        stock: 1,
      });
      return { session: async () => (await landed, 0) } as never;
    }
    return realCount(...args) as never;
  });
  try {
    const res = await remove(c.id, c.name);
    assert.equal(res.status, 409, JSON.stringify(res.body));
    assert.equal(res.body.error.code, "CATEGORY_HAS_PRODUCTS");
  } finally {
    countDocuments.mock.restore();
  }
  assert.deepEqual(
    await CategoryModel.findById(c.id).lean(),
    original,
    "the category is back exactly as it was"
  );
});

test("a product save into a category deleted at the same moment is undone and refused", async () => {
  const c = await category();
  // Simulates the race: the category passes the product's existence check, then is gone before the save ends.
  const exists = mock.method(CategoryModel, "exists", async () => ({
    _id: new mongoose.Types.ObjectId(c.id),
  }));
  await CategoryModel.deleteOne({ _id: c.id });
  let res;
  try {
    res = await asAdmin("POST", "/products", {
      nameEn: `Orphan ${count}`,
      nameNp: "x",
      price: 900,
      unit: "1 kg",
      stock: 3,
      category: c.id,
    });
  } finally {
    exists.mock.restore();
  }
  assert.equal(res.status, 400, JSON.stringify(res.body));
  assert.ok(res.body.error.details.category);
  assert.equal(
    await ProductModel.exists({ category: c.id }),
    null,
    "no product left pointing at a missing category"
  );
});

test("deleting checks the id and the body", async () => {
  assert.equal((await remove("not-an-id", "x")).status, 400);
  assert.equal((await remove(String(new mongoose.Types.ObjectId()), "x")).status, 404);
  const c = await category();
  const extra = await api("DELETE", `/admin/categories/${c.id}`, {
    cookie: adminCookie,
    body: { confirmName: c.name, cascade: true },
  });
  assert.equal(extra.status, 400, "strict body: no cascade or extra options");
  assert.ok(await CategoryModel.exists({ _id: c.id }));
});

test("hiding and showing a category still work, separately from deletion", async () => {
  const c = await category();
  assert.equal((await asAdmin("PATCH", `/categories/${c.id}`, { isActive: false })).status, 200);
  assert.equal((await CategoryModel.findById(c.id).lean())?.isActive, false);
  assert.equal((await asAdmin("PATCH", `/categories/${c.id}`, { isActive: true })).status, 200);
  assert.equal((await CategoryModel.findById(c.id).lean())?.isActive, true);
});
