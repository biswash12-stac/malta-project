// Inventory audit trail: every admin stock change is recorded with the stock before and after, the
// change, an optional reason, the admin and the time, in the same transaction as the guarded stock
// write. A replica set, because that write runs in a transaction and orders change stock concurrently.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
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
let StockAdjustmentModel: typeof import("../src/modules/products/stock-adjustment.model.js").StockAdjustmentModel;

let nextIp = 1;
let productCount = 0;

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

const register = async (email: string, username: string) => {
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${nextIp++ & 255}.1` },
    body: JSON.stringify({ username, email, password: "Pass-word-123" }),
  });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};

const create = async (overrides: Record<string, unknown> = {}) => {
  const res = await asAdmin("POST", "/products", {
    nameEn: `Red Lentils ${++productCount}`,
    nameNp: "मसुरो",
    price: 1500,
    unit: "1 kg",
    stock: 10,
    category: categoryId,
    ...overrides,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.product;
};
const history = (id: string, query = "") =>
  asAdmin("GET", `/admin/products/${id}/stock-history${query}`);
const stockOf = async (id: string) => (await ProductModel.findById(id).lean())?.stock;
const order = (productId: string, qty: number) =>
  api("POST", "/orders", {
    cookie: customerCookie,
    body: {
      items: [{ productId, qty }],
      delivery: {
        name: "Sita",
        phone: "+356 7912 3456",
        address: "12 Triq il-Kbira",
        locality: "Birkirkara",
      },
    },
  });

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
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ StockAdjustmentModel } = await import("../src/modules/products/stock-adjustment.model.js"));
  await connectDB();

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  customerCookie = await register("customer@example.test", "Customer");
  adminCookie = await register("admin@example.test", "Shop Admin");
  await UserModel.updateOne({ email: "admin@example.test" }, { role: "admin" });
  categoryId = String((await CategoryModel.create({ name: "Pulses", slug: "pulses" }))._id);
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("a stock change records before, after, change, reason, admin and time; newest first", async () => {
  const product = await create({ stock: 10 });
  const started = Date.now();
  let res = await asAdmin("PATCH", `/products/${product._id}`, {
    stock: 25,
    expectedStock: 10,
    stockReason: "  Delivery from supplier  ",
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  res = await asAdmin("PATCH", `/products/${product._id}`, { stock: 23, expectedStock: 25 });
  assert.equal(res.status, 200);

  const page = await history(product._id);
  assert.equal(page.status, 200);
  assert.deepEqual(page.body.data.pagination, { page: 1, limit: 20, total: 2, totalPages: 1 });
  const [latest, first] = page.body.data.items;
  assert.deepEqual(
    { before: first.before, after: first.after, change: first.change, reason: first.reason },
    { before: 10, after: 25, change: 15, reason: "Delivery from supplier" }
  );
  assert.deepEqual(
    { before: latest.before, after: latest.after, change: latest.change, reason: latest.reason },
    { before: 25, after: 23, change: -2, reason: null },
    "the reason is optional"
  );
  assert.equal(first.by.username, "Shop Admin");
  assert.ok(first.by._id && !("email" in first.by) && !("passwordHash" in first.by));
  assert.ok(Date.parse(first.createdAt) >= started - 1000);
  assert.deepEqual(Object.keys(first).sort(), [
    "_id",
    "after",
    "before",
    "by",
    "change",
    "createdAt",
    "reason",
  ]);
});

test("the history is paginated", async () => {
  const product = await create({ stock: 0 });
  for (let i = 0; i < 3; i++) {
    const res = await asAdmin("PATCH", `/products/${product._id}`, {
      stock: i + 1,
      expectedStock: i,
    });
    assert.equal(res.status, 200);
  }
  const page = await history(product._id, "?page=2&limit=2");
  assert.deepEqual(page.body.data.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });
  assert.deepEqual(
    page.body.data.items.map((e: { after: number }) => e.after),
    [1],
    "oldest last"
  );
});

test("nothing is recorded when the stock doesn't change or the change is refused", async () => {
  const product = await create({ stock: 8 });
  assert.equal((await asAdmin("PATCH", `/products/${product._id}`, { unit: "2 kg" })).status, 200);
  assert.equal(
    (await asAdmin("PATCH", `/products/${product._id}`, { stock: 8, expectedStock: 8 })).status,
    200,
    "saving the same stock is allowed but isn't an adjustment"
  );

  // An order lands after the admin opened the form: the stale change is refused and not recorded.
  assert.equal((await order(product._id, 2)).status, 201);
  const stale = await asAdmin("PATCH", `/products/${product._id}`, { stock: 30, expectedStock: 8 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "STOCK_CHANGED");

  assert.equal(await stockOf(product._id), 6);
  assert.equal((await history(product._id)).body.data.pagination.total, 0);
});

test("a stock change whose save fails is rolled back with its history entry", async () => {
  await create({ sku: "DAL-1KG" });
  const product = await create({ stock: 5 });
  const res = await asAdmin("PATCH", `/products/${product._id}`, {
    stock: 50,
    expectedStock: 5,
    sku: "dal-1kg",
    stockReason: "Recount",
  });
  assert.equal(res.status, 409, "the SKU is taken");
  assert.equal(await stockOf(product._id), 5, "the stock change was rolled back");
  assert.equal(await StockAdjustmentModel.countDocuments({ product: product._id }), 0);
});

test("the reason is validated and only accepted with a stock change", async () => {
  const product = await create({ stock: 4 });
  for (const body of [
    { stock: 5, expectedStock: 4, stockReason: "x".repeat(201) },
    { stock: 5, expectedStock: 4, stockReason: "   " },
    { stock: 5, expectedStock: 4, stockReason: 7 },
    { unit: "3 kg", stockReason: "Recount" },
  ]) {
    const res = await asAdmin("PATCH", `/products/${product._id}`, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
    assert.ok(res.body.error.details.stockReason, JSON.stringify(res.body.error.details));
  }
  assert.equal(await stockOf(product._id), 4);
});

test("a hidden product's history is still available to the admin", async () => {
  const product = await create({ stock: 3 });
  await asAdmin("PATCH", `/products/${product._id}`, {
    stock: 0,
    expectedStock: 3,
    stockReason: "Damaged",
  });
  assert.equal((await asAdmin("DELETE", `/products/${product._id}`)).status, 200);
  const page = await history(product._id);
  assert.equal(page.status, 200);
  assert.equal(page.body.data.items[0].reason, "Damaged");
});

test("only admins can read the history; unknown and invalid IDs are refused", async () => {
  const product = await create();
  assert.equal(
    (await api("GET", `/admin/products/${product._id}/stock-history`, { cookie: customerCookie }))
      .status,
    403
  );
  assert.equal((await api("GET", `/admin/products/${product._id}/stock-history`)).status, 401);
  assert.equal((await history(new mongoose.Types.ObjectId().toString())).status, 404);
  assert.equal((await history("not-an-id")).status, 400);
  assert.equal((await history(product._id, "?limit=101")).status, 400);
});
