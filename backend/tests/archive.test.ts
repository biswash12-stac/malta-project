// Archive (soft delete) for products and orders: admin-only endpoints that move clutter out of the
// admin lists without breaking order history. A replica set, because the product archive runs in a
// transaction that must conflict with a concurrent checkout of the same product.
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
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;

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

const createProduct = async (overrides: Record<string, unknown> = {}) => {
  const res = await asAdmin("POST", "/products", {
    nameEn: `Archive Rice ${++productCount}`,
    nameNp: "चामल",
    price: 1500,
    unit: "1 kg",
    stock: 50,
    category: categoryId,
    ...overrides,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.product as { _id: string; slug: string; sku?: string };
};

// Each order comes from its own customer: the checkout limit is per account and per address.
let customerCount = 0;
const placeOrder = async (productId: string, qty = 2) => {
  const cookie =
    customerCount === 0 ? customerCookie : await register(`buyer${customerCount}@example.com`);
  customerCount++;
  const res = await api("POST", "/orders", {
    cookie,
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
  return { ...res, cookie };
};
const orderFor = async (productId: string) => {
  const res = await placeOrder(productId);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { id: res.body.data.order._id as string, cookie: res.cookie };
};
const setStatus = (id: string, status: string) =>
  asAdmin("PATCH", `/admin/orders/${id}/status`, { status });
const deliver = async (id: string) => {
  for (const status of ["confirmed", "packed", "out_for_delivery", "delivered"]) {
    assert.equal((await setStatus(id, status)).status, 200, status);
  }
};
const adminProductIds = async (query = "") =>
  (
    (await asAdmin("GET", `/admin/products?limit=50${query}`)).body.data.items as { _id: string }[]
  ).map((p) => p._id);
const adminOrderIds = async (query = "") =>
  (
    (await asAdmin("GET", `/admin/orders?limit=50${query}`)).body.data.items as { _id: string }[]
  ).map((o) => o._id);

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
  ({ OrderModel } = await import("../src/modules/orders/order.model.js"));
  await connectDB();
  await ProductModel.syncIndexes();
  await OrderModel.syncIndexes();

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

// --- Products ----------------------------------------------------------------------------------------

test("archiving an unused product removes it from the admin list and the shop, but keeps it", async () => {
  const product = await createProduct();
  const res = await asAdmin("POST", `/admin/products/${product._id}/archive`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.data.product.deletedAt, "deletedAt is set");
  assert.equal(res.body.data.product.isActive, false, "also hidden, so every shop query skips it");

  assert.ok(!(await adminProductIds()).includes(product._id), "gone from the normal admin list");
  assert.ok(
    (await adminProductIds("&archived=true")).includes(product._id),
    "listed under archived"
  );

  assert.equal((await api("GET", `/products/${product.slug}`)).status, 404, "not in the shop");
  const opened = await asAdmin("GET", `/admin/products/${product._id}`);
  assert.equal(opened.status, 200, "an admin can still open it");
  assert.ok(opened.body.data.product.deletedAt);
  const stored = await ProductModel.findById(product._id).lean();
  assert.ok(stored?.deletedBy, "who archived it is recorded");
});

test("an archived product can't be ordered", async () => {
  const product = await createProduct();
  await asAdmin("POST", `/admin/products/${product._id}/archive`);
  const res = await placeOrder(product._id);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "ITEMS_UNAVAILABLE");
});

test("a product in an open order can't be archived; once that order is final it can", async () => {
  const product = await createProduct();
  const { id } = await orderFor(product._id);

  const refused = await asAdmin("POST", `/admin/products/${product._id}/archive`);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, "PRODUCT_IN_OPEN_ORDERS");
  const unchanged = await ProductModel.findById(product._id).lean();
  assert.equal(unchanged?.deletedAt ?? null, null, "nothing was archived");
  assert.equal(unchanged?.isActive, true, "and it was not hidden either");

  await deliver(id); // delivered is final: the order keeps its own snapshot of the product
  const archived = await asAdmin("POST", `/admin/products/${product._id}/archive`);
  assert.equal(archived.status, 200, JSON.stringify(archived.body));

  const order = await asAdmin("GET", `/admin/orders/${id}`);
  assert.equal(
    order.body.data.order.items[0].nameSnapshot,
    `Archive Rice ${productCount}`,
    "the old order still reads"
  );
});

test("an archived product can't be edited until it is restored; restoring keeps it hidden", async () => {
  const product = await createProduct();
  await asAdmin("POST", `/admin/products/${product._id}/archive`);

  const edit = await asAdmin("PATCH", `/products/${product._id}`, { price: 1700 });
  assert.equal(edit.status, 409);
  assert.equal(edit.body.error.code, "PRODUCT_ARCHIVED");

  const again = await asAdmin("POST", `/admin/products/${product._id}/archive`);
  assert.equal(again.status, 409, "archiving twice is refused");

  const restored = await asAdmin("POST", `/admin/products/${product._id}/restore`);
  assert.equal(restored.status, 200, JSON.stringify(restored.body));
  assert.equal(restored.body.data.product.deletedAt, null);
  assert.equal(restored.body.data.product.isActive, false, "hidden until an admin shows it again");
  assert.ok((await adminProductIds()).includes(product._id), "back in the normal admin list");
  assert.ok(!(await adminProductIds("&archived=true")).includes(product._id));

  assert.equal((await asAdmin("PATCH", `/products/${product._id}`, { price: 1700 })).status, 200);
  const twice = await asAdmin("POST", `/admin/products/${product._id}/restore`);
  assert.equal(twice.status, 409, "restoring a product that isn't archived is refused");
});

test("archiving races a checkout of the same product: never both, and a refused archive changes nothing", async () => {
  for (let round = 0; round < 8; round++) {
    const product = await createProduct();
    const [checkout, archive] = await Promise.all([
      placeOrder(product._id),
      asAdmin("POST", `/admin/products/${product._id}/archive`),
    ]);
    const ordered = checkout.status === 201;
    const archived = archive.status === 200;
    assert.ok(
      !(ordered && archived),
      `round ${round}: an order was placed and the product archived`
    );
    assert.ok(ordered || archived, `round ${round}: one of them succeeds`);
    const stored = await ProductModel.findById(product._id).lean();
    if (!archived) {
      assert.equal(
        stored?.deletedAt ?? null,
        null,
        `round ${round}: a refused archive left the product archived`
      );
      assert.equal(
        stored?.isActive,
        true,
        `round ${round}: a refused archive left the product hidden`
      );
    }
  }
});

test("product archive endpoints are admin-only and check the id", async () => {
  const product = await createProduct();
  for (const action of ["archive", "restore"]) {
    const path = `/admin/products/${product._id}/${action}`;
    assert.equal((await api("POST", path)).status, 401, `${action} signed out`);
    assert.equal(
      (await api("POST", path, { cookie: customerCookie })).status,
      403,
      `${action} as customer`
    );
    assert.equal((await asAdmin("POST", `/admin/products/not-an-id/${action}`)).status, 400);
    assert.equal(
      (await asAdmin("POST", `/admin/products/${new mongoose.Types.ObjectId()}/${action}`)).status,
      404
    );
  }
});

// --- Orders --------------------------------------------------------------------------------------------

test("only a cancelled order can be archived: open, delivered and paid orders are kept", async () => {
  const product = await createProduct();

  const open = await orderFor(product._id);
  const refusedOpen = await asAdmin("POST", `/admin/orders/${open.id}/archive`);
  assert.equal(refusedOpen.status, 409);
  assert.equal(refusedOpen.body.error.code, "ORDER_NOT_ARCHIVABLE");

  const delivered = await orderFor(product._id);
  await deliver(delivered.id);
  assert.equal(
    (await asAdmin("POST", `/admin/orders/${delivered.id}/archive`)).status,
    409,
    "delivered"
  );
  assert.equal(
    (await asAdmin("PATCH", `/admin/orders/${delivered.id}/payment`, { paymentStatus: "paid" }))
      .status,
    200
  );
  assert.equal(
    (await asAdmin("POST", `/admin/orders/${delivered.id}/archive`)).status,
    409,
    "delivered and paid"
  );

  const stored = await OrderModel.findById(open.id).lean();
  assert.equal(stored?.deletedAt ?? null, null);
});

test("archiving a cancelled order hides it from the admin lists and today's count, not from its customer", async () => {
  const product = await createProduct();
  const { id, cookie } = await orderFor(product._id);
  assert.equal((await setStatus(id, "cancelled")).status, 200);
  const todayBefore = (await asAdmin("GET", "/admin/stats")).body.data.ordersToday;

  const res = await asAdmin("POST", `/admin/orders/${id}/archive`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.data.order.deletedAt);
  assert.ok((await OrderModel.findById(id).lean())?.deletedBy, "who archived it is recorded");

  assert.ok(!(await adminOrderIds()).includes(id), "not in the admin list");
  assert.ok(
    !(await adminOrderIds("&status=cancelled")).includes(id),
    "not under its status either"
  );
  assert.ok((await adminOrderIds("&archived=true")).includes(id), "listed under archived");
  assert.equal((await asAdmin("GET", "/admin/stats")).body.data.ordersToday, todayBefore - 1);
  assert.equal(
    (await asAdmin("GET", `/admin/orders/${id}`)).status,
    200,
    "an admin can still open it"
  );

  const mine = await api("GET", "/orders/mine", { cookie });
  assert.ok(
    mine.body.data.items.some((o: { _id: string }) => o._id === id),
    "the customer keeps their record"
  );

  assert.equal(
    (await asAdmin("POST", `/admin/orders/${id}/archive`)).status,
    409,
    "archiving twice is refused"
  );
  const restored = await asAdmin("POST", `/admin/orders/${id}/restore`);
  assert.equal(restored.status, 200);
  assert.equal(restored.body.data.order.deletedAt, null);
  assert.ok((await adminOrderIds()).includes(id), "back in the admin list");
  assert.equal(
    (await asAdmin("POST", `/admin/orders/${id}/restore`)).status,
    409,
    "restoring twice is refused"
  );
});

test("order archive endpoints are admin-only and check the id", async () => {
  const product = await createProduct();
  const { id } = await orderFor(product._id);
  for (const action of ["archive", "restore"]) {
    const path = `/admin/orders/${id}/${action}`;
    assert.equal((await api("POST", path)).status, 401);
    assert.equal((await api("POST", path, { cookie: customerCookie })).status, 403);
    assert.equal((await asAdmin("POST", `/admin/orders/nope/${action}`)).status, 400);
    assert.equal(
      (await asAdmin("POST", `/admin/orders/${new mongoose.Types.ObjectId()}/${action}`)).status,
      404
    );
  }
});

// --- SKU snapshot ----------------------------------------------------------------------------------------

test("new order lines keep the product's SKU, so the order reads the same after the product changes", async () => {
  const withSku = await createProduct({ sku: "ARC-RICE-1" });
  const { id } = await orderFor(withSku._id);
  await asAdmin("PATCH", `/products/${withSku._id}`, { sku: "ARC-RICE-2", nameEn: "Renamed Rice" });
  const order = (await asAdmin("GET", `/admin/orders/${id}`)).body.data.order;
  assert.equal(order.items[0].skuSnapshot, "ARC-RICE-1");
  assert.notEqual(order.items[0].nameSnapshot, "Renamed Rice");

  const without = await createProduct();
  const other = await orderFor(without._id);
  const line = (await asAdmin("GET", `/admin/orders/${other.id}`)).body.data.order.items[0];
  assert.equal(line.skuSnapshot, undefined, "no SKU is invented for a product without one");
});

test("a customer's own edit keeps the SKU snapshot", async () => {
  const product = await createProduct({ sku: "ARC-EDIT-1" });
  const { id, cookie } = await orderFor(product._id);
  const edited = await api("PATCH", `/orders/${id}`, {
    cookie,
    body: { items: [{ productId: product._id, qty: 3 }] },
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  const stored = await OrderModel.findById(id).lean();
  assert.equal(stored?.items[0].skuSnapshot, "ARC-EDIT-1");
});
