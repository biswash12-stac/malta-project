// Phase A admin product management: optional unique SKU, stock-status filters and sorting on the admin
// list, and stale-stock protection (expectedStock). A replica set, because the stock guard runs in a
// transaction, and because orders (which change stock concurrently) need one.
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

const register = async (email: string) => {
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${nextIp++ & 255}.1` },
    body: JSON.stringify({ username: "Test", email, password: "Password-123" }),
  });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};

const productBody = (overrides: Record<string, unknown> = {}) => ({
  nameEn: `Basmati Rice ${++productCount}`,
  nameNp: "बासमती चामल",
  price: 1500,
  unit: "1 kg",
  stock: 10,
  category: categoryId,
  ...overrides,
});
const create = async (overrides: Record<string, unknown> = {}) => {
  const res = await asAdmin("POST", "/products", productBody(overrides));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.product;
};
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

// --- SKU -------------------------------------------------------------------------------------------

test("a SKU is optional, and is stored trimmed and upper-case", async () => {
  const without = await create();
  assert.equal(without.sku, undefined, "no SKU is invented");
  const withSku = await create({ sku: "  ri-basmati.1kg " });
  assert.equal(withSku.sku, "RI-BASMATI.1KG");
});

test("many products can have no SKU; a SKU is unique, ignoring case", async () => {
  await create();
  await create(); // a second product without a SKU is fine (partial index)
  await create({ sku: "DAL-500" });
  const clash = await asAdmin("POST", "/products", productBody({ sku: "dal-500" }));
  assert.equal(clash.status, 409);
  assert.deepEqual(clash.body.error.details, { sku: ["A product with this SKU already exists"] });
});

test("a SKU with spaces or other characters, or longer than 64, is a 400 on the sku field", async () => {
  for (const sku of ["AB 12", "AB#12", "-AB", "", "A".repeat(65)]) {
    const res = await asAdmin("POST", "/products", productBody({ sku }));
    assert.equal(res.status, 400, sku);
    assert.ok(res.body.error.details.sku, sku);
  }
});

test("a SKU can be set, changed and cleared on edit; a taken one is a 409", async () => {
  const a = await create({ sku: "TEA-1" });
  const b = await create();
  const taken = await asAdmin("PATCH", `/products/${b._id}`, { sku: "tea-1" });
  assert.equal(taken.status, 409);
  assert.deepEqual(taken.body.error.details, { sku: ["A product with this SKU already exists"] });

  const cleared = await asAdmin("PATCH", `/products/${a._id}`, { sku: null });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.data.product.sku, undefined);
  assert.equal(
    (await ProductModel.findById(a._id).lean())?.sku,
    undefined,
    "removed, not stored as null"
  );

  const moved = await asAdmin("PATCH", `/products/${b._id}`, { sku: "tea-1" });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.data.product.sku, "TEA-1");
});

test("a duplicate English name still says so (on nameEn), not the SKU", async () => {
  const first = await create({ sku: "OIL-1" });
  const res = await asAdmin("POST", "/products", productBody({ nameEn: first.nameEn }));
  assert.equal(res.status, 409);
  assert.deepEqual(res.body.error.details, {
    nameEn: ["A product with this English name already exists"],
  });
});

test("the SKU is admin-only: the public list and detail don't include it", async () => {
  const product = await create({ sku: "HIDDEN-1" });
  const detail = await api("GET", `/products/${product.slug}`);
  assert.equal(detail.status, 200);
  assert.equal("sku" in detail.body.data.product, false);
  const list = await api("GET", `/products?q=${encodeURIComponent(product.nameEn)}`);
  assert.ok(list.body.data.items.every((item: object) => !("sku" in item)));
});

test("admin search finds a product by its exact SKU, first", async () => {
  const product = await create({ sku: "FIND-ME-42" });
  const res = await asAdmin("GET", "/admin/products?q=find-me-42");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.items[0]?._id, product._id);
});

// --- Admin list: stock status and sorting ----------------------------------------------------------

test("stockStatus=out lists only products with no stock; low lists 1 to 5", async () => {
  const out = await create({ stock: 0 });
  const low = await create({ stock: 3 });
  const edge = await create({ stock: 5 });
  const plenty = await create({ stock: 6 });

  const outIds = (
    await asAdmin("GET", "/admin/products?stockStatus=out&limit=50")
  ).body.data.items.map((p: any) => p._id);
  assert.ok(outIds.includes(out._id));
  assert.ok(!outIds.includes(low._id) && !outIds.includes(plenty._id));

  const lowRes = await asAdmin("GET", "/admin/products?stockStatus=low&limit=50");
  const lowIds = lowRes.body.data.items.map((p: any) => p._id);
  assert.ok(lowIds.includes(low._id) && lowIds.includes(edge._id));
  assert.ok(!lowIds.includes(out._id) && !lowIds.includes(plenty._id));
  assert.ok(lowRes.body.data.items.every((p: any) => p.stock >= 1 && p.stock <= 5));
  assert.equal(lowRes.body.data.pagination.total, lowRes.body.data.items.length);
});

test("the admin list sorts by price, stock and name, both ways, and pages stay consistent", async () => {
  const check = async (sort: string, key: string, dir: 1 | -1) => {
    const res = await asAdmin("GET", `/admin/products?sort=${sort}&limit=50`);
    assert.equal(res.status, 200, sort);
    const values = res.body.data.items.map((p: any) => p[key]);
    const sorted = [...values].sort((a, b) =>
      typeof a === "string"
        ? dir * a.localeCompare(b, "en", { sensitivity: "base" })
        : dir * (a - b)
    );
    assert.deepEqual(values, sorted, sort);
  };
  await create({ price: 99, stock: 1 });
  await create({ price: 99999, stock: 99 });
  await check("price-asc", "price", 1);
  await check("price-desc", "price", -1);
  await check("stock-asc", "stock", 1);
  await check("stock-desc", "stock", -1);
  await check("name-asc", "nameEn", 1);
  await check("name-desc", "nameEn", -1);

  const oldest = await asAdmin("GET", "/admin/products?sort=oldest&limit=1");
  const newest = await asAdmin("GET", "/admin/products?sort=newest&limit=1");
  assert.notEqual(oldest.body.data.items[0]._id, newest.body.data.items[0]._id);
});

test("sorting also applies to search results", async () => {
  await create({ nameEn: "Jeera Rice Cheap", price: 100 });
  await create({ nameEn: "Jeera Rice Dear", price: 9000 });
  const res = await asAdmin("GET", "/admin/products?q=jeera&sort=price-desc");
  assert.deepEqual(
    res.body.data.items.map((p: any) => p.nameEn),
    ["Jeera Rice Dear", "Jeera Rice Cheap"]
  );
});

test("unknown stockStatus or sort values are a 400", async () => {
  assert.equal((await asAdmin("GET", "/admin/products?stockStatus=none")).status, 400);
  assert.equal((await asAdmin("GET", "/admin/products?sort=random")).status, 400);
});

// --- Stale stock --------------------------------------------------------------------------------

test("changing stock needs expectedStock; expectedStock alone is refused", async () => {
  const product = await create();
  const noExpected = await asAdmin("PATCH", `/products/${product._id}`, { stock: 20 });
  assert.equal(noExpected.status, 400);
  assert.ok(noExpected.body.error.details.expectedStock);
  const onlyExpected = await asAdmin("PATCH", `/products/${product._id}`, { expectedStock: 10 });
  assert.equal(onlyExpected.status, 400);
  assert.equal(await stockOf(product._id), 10);
});

test("a matching expectedStock updates stock", async () => {
  const product = await create({ stock: 10 });
  const res = await asAdmin("PATCH", `/products/${product._id}`, { stock: 25, expectedStock: 10 });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.product.stock, 25);
});

test("an order placed after the form loaded makes the admin's stock edit a 409, and nothing is saved", async () => {
  const product = await create({ stock: 10 });
  // The admin opens the form (stock 10), then a customer buys 2.
  assert.equal((await order(product._id, 2)).status, 201);
  assert.equal(await stockOf(product._id), 8);

  const stale = await asAdmin("PATCH", `/products/${product._id}`, {
    stock: 15,
    expectedStock: 10,
    nameNp: "नयाँ नाम",
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "STOCK_CHANGED");
  assert.deepEqual(stale.body.error.details, { currentStock: 8 });
  const stored = await ProductModel.findById(product._id).lean();
  assert.equal(stored?.stock, 8, "the order's change is kept");
  assert.equal(stored?.nameNp, "बासमती चामल", "the rest of the edit isn't half-saved");

  // Retrying with the current value works.
  const retry = await asAdmin("PATCH", `/products/${product._id}`, { stock: 15, expectedStock: 8 });
  assert.equal(retry.status, 200);
  assert.equal(await stockOf(product._id), 15);
});

test("an admin stock edit racing an order never overwrites the order's stock change", async () => {
  const seen = { adminFirst: 0, orderFirst: 0 };
  for (let round = 0; round < 24; round++) {
    const product = await create({ stock: 10 });
    // Staggered starts (0–35 ms), so both orders of arrival happen across the rounds.
    const delay = (round % 4) * 12;
    const [edit, placed] = await Promise.all([
      new Promise((r) => setTimeout(r, delay)).then(() =>
        asAdmin("PATCH", `/products/${product._id}`, { stock: 100, expectedStock: 10 })
      ),
      order(product._id, 2),
    ]);
    seen[edit.status === 200 ? "adminFirst" : "orderFirst"]++;
    const final = await stockOf(product._id);
    assert.equal(placed.status, 201, JSON.stringify(placed.body));
    if (edit.status === 200) {
      assert.equal(final, 98, `round ${round}: the admin set 100 first, then the order took 2`);
    } else {
      assert.equal(edit.status, 409, `round ${round}: ${JSON.stringify(edit.body)}`);
      assert.equal(final, 8, `round ${round}: the order went first, so the stale edit was refused`);
    }
  }
  // Both arrival orders must actually have happened, or this test proves nothing about the race.
  assert.ok(seen.adminFirst > 0 && seen.orderFirst > 0, JSON.stringify(seen));
});

test("edits without stock work as before (no expectedStock needed)", async () => {
  const product = await create();
  const hidden = await asAdmin("PATCH", `/products/${product._id}`, { isActive: false });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.body.data.product.isActive, false);
  const renamed = await asAdmin("PATCH", `/products/${product._id}`, { nameNp: "अर्को" });
  assert.equal(renamed.status, 200);
  assert.equal(await stockOf(product._id), 10);
});

test("non-admins can't use the new filters, sorting or SKU writes", async () => {
  assert.equal((await api("GET", "/admin/products?stockStatus=low")).status, 401);
  assert.equal(
    (await api("GET", "/admin/products?sort=price-asc", { cookie: customerCookie })).status,
    403
  );
  const product = await create();
  const patch = await api("PATCH", `/products/${product._id}`, {
    cookie: customerCookie,
    body: { sku: "X-1" },
  });
  assert.equal(patch.status, 403);
});
