// GET /products/sitemap: only what search engines may index. Active products in visible categories,
// never archived, hidden or E2E products, never generated development products outside production,
// and only categories that hold at least one eligible product. Public fields only.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let adminCookie: string;
let nextIp = 1;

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

let catVisible: string;
let catHidden: string;
let catEmpty: string;
let catOnlyHidden: string;
const product = async (nameEn: string, category: string, extra: Record<string, unknown> = {}) => {
  const res = await asAdmin("POST", "/products", {
    nameEn,
    nameNp: "x",
    price: 1000,
    unit: "1 kg",
    stock: 5,
    category,
    ...extra,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.product as { _id: string; slug: string };
};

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
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  const { ProductModel } = await import("../src/modules/products/product.model.js");
  await connectDB();
  await ProductModel.syncIndexes();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.1" },
    body: JSON.stringify({
      username: "Admin",
      email: "admin@example.com",
      password: "Password-123",
    }),
  });
  adminCookie = res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  await UserModel.updateOne({ email: "admin@example.com" }, { role: "admin" });
  catVisible = String((await CategoryModel.create({ name: "Rice", slug: "rice" }))._id);
  catHidden = String(
    (await CategoryModel.create({ name: "Hidden Shelf", slug: "hidden-shelf", isActive: false }))
      ._id
  );
  catEmpty = String((await CategoryModel.create({ name: "Tech", slug: "tech" }))._id);
  catOnlyHidden = String((await CategoryModel.create({ name: "Spirits", slug: "spirits" }))._id);

  await product("Client Basmati Rice", catVisible);
  const hidden = await product("Hidden Client Whisky", catOnlyHidden);
  await asAdmin("PATCH", `/products/${hidden._id}`, { isActive: false }); // a genuine product, hidden on purpose
  const archived = await product("Archived Lentils", catVisible);
  await asAdmin("POST", `/admin/products/${archived._id}/archive`);
  await product("Product In Hidden Category", catHidden);
  await product("E2E Test Rice 5kg", catVisible);
  await product("Pure Ghee 500 g", catVisible); // a name from the development catalogue seed
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("the sitemap lists only indexable products and the categories that hold them", async () => {
  const res = await api("GET", "/products/sitemap");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const slugs = res.body.data.products.map((p: { slug: string }) => p.slug).sort();
  assert.deepEqual(
    slugs,
    ["client-basmati-rice"],
    "hidden, archived, hidden-category, E2E and dev-seed products are left out"
  );
  assert.deepEqual(
    res.body.data.categories.map((c: { slug: string }) => c.slug),
    ["rice"],
    "empty, hidden and all-hidden categories are left out"
  );
});

test("each entry carries only its slug and last change, nothing private", async () => {
  const res = await api("GET", "/products/sitemap");
  for (const entry of [...res.body.data.products, ...res.body.data.categories]) {
    assert.deepEqual(Object.keys(entry).sort(), ["slug", "updatedAt"]);
    assert.ok(!Number.isNaN(Date.parse(entry.updatedAt)));
  }
});

test("it takes no parameters", async () => {
  assert.equal((await api("GET", "/products/sitemap?limit=5")).status, 400);
});

test("hidden status alone never marks a product as test data: shown again, it is listed", async () => {
  const hidden = await asAdmin("GET", "/admin/products?q=Hidden%20Client%20Whisky&isActive=false");
  const id = hidden.body.data.items[0]._id;
  await asAdmin("PATCH", `/products/${id}`, { isActive: true });
  const res = await api("GET", "/products/sitemap");
  assert.ok(
    res.body.data.products.some((p: { slug: string }) => p.slug === "hidden-client-whisky")
  );
  assert.ok(res.body.data.categories.some((c: { slug: string }) => c.slug === "spirits"));
});
