// Admin Sales & Analytics (GET /admin/analytics) and the purchase-cost data behind gross profit.
// Revenue is earned on delivery: a delivered order counts on the Malta day of its "delivered" status
// entry. Orders for the aggregation tests are written straight into the in-memory database, so the
// delivery times (and the Malta day boundaries around them) are exact.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { withShownPrices } from "./helpers/shown-prices.js";

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let adminCookie: string;
let customerCookie: string;
let customerId: mongoose.Types.ObjectId;
let categoryId: string;
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;
let nextIp = 1;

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
const analytics = (from: string, to: string, cookie = adminCookie) =>
  api("GET", `/admin/analytics?from=${from}&to=${to}`, { cookie });

const register = async (email: string) => {
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${nextIp++ & 255}.1` },
    body: JSON.stringify({ username: "Test", email, password: "Password-123" }),
  });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};

// A product id per name, so the same product in several orders groups together.
const ids = new Map<string, mongoose.Types.ObjectId>();
const productId = (name: string) => {
  if (!ids.has(name)) ids.set(name, new mongoose.Types.ObjectId());
  return ids.get(name)!;
};
type Line = { name: string; price: number; qty: number; cost?: number };
let orderNo = 0;
// Inserts an order as it would be after its lifecycle: delivered at `deliveredAt` (UTC instant),
// or left at `status`. Totals follow the shop's rules (free delivery from €30).
const insertOrder = async ({
  lines,
  status = "delivered",
  placedAt,
  deliveredAt,
  paymentStatus = "pending",
}: {
  lines: Line[];
  status?: string;
  placedAt: string;
  deliveredAt?: string;
  paymentStatus?: string;
}) => {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const deliveryFee = subtotal >= 3000 ? 0 : 500;
  const by = new mongoose.Types.ObjectId();
  const history = [{ status: "pending", at: new Date(placedAt), by, note: "" }];
  if (status === "delivered") {
    for (const s of ["confirmed", "packed", "out_for_delivery"])
      history.push({ status: s, at: new Date(placedAt), by, note: "" });
    history.push({ status: "delivered", at: new Date(deliveredAt ?? placedAt), by, note: "" });
  } else if (status !== "pending") history.push({ status, at: new Date(placedAt), by, note: "" });
  await OrderModel.collection.insertOne({
    orderNumber: `NG-TEST-${String(++orderNo).padStart(4, "0")}`,
    user: customerId,
    items: lines.map((l) => ({
      productId: productId(l.name),
      nameSnapshot: l.name,
      unitSnapshot: "1 kg",
      priceSnapshot: l.price,
      qty: l.qty,
      ...(l.cost !== undefined && { costSnapshot: l.cost }),
    })),
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    delivery: {
      name: "Sita",
      phone: "79123456",
      address: "12 Triq il-Kbira",
      locality: "Birkirkara",
      note: "",
    },
    paymentMethod: "COD",
    paymentStatus,
    status,
    estimatedDeliveryDate: null,
    statusHistory: history,
    deletedAt: null,
    deletedBy: null,
    createdAt: new Date(placedAt),
    updatedAt: new Date(deliveredAt ?? placedAt),
  });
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
  customerId = (await UserModel.findOne({ email: "customer@example.com" }).lean())!._id;
  categoryId = String((await CategoryModel.create({ name: "Rice", slug: "rice" }))._id);
});

beforeEach(async () => {
  await OrderModel.deleteMany({});
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

// --- Access and validation --------------------------------------------------------------------------

test("analytics is admin-only", async () => {
  assert.equal((await api("GET", "/admin/analytics?from=2026-03-01&to=2026-03-31")).status, 401);
  assert.equal((await analytics("2026-03-01", "2026-03-31", customerCookie)).status, 403);
  assert.equal((await analytics("2026-03-01", "2026-03-31")).status, 200);
});

test("the date range is validated", async () => {
  for (const query of [
    "from=2026-03-31&to=2026-03-01", // reversed
    "from=2026-3-1&to=2026-03-31", // not YYYY-MM-DD
    "from=2026-02-30&to=2026-03-31", // no such day
    "from=2024-01-01&to=2026-03-31", // longer than two years
    "to=2026-03-31", // from missing
    "from=2026-03-01&to=2026-03-31&extra=1", // unknown parameter
  ]) {
    const res = await api("GET", `/admin/analytics?${query}`, { cookie: adminCookie });
    assert.equal(res.status, 400, query);
  }
});

// --- Empty data ------------------------------------------------------------------------------------------

test("an empty range returns zeros and unavailable averages, with every day present", async () => {
  const res = await analytics("2026-02-01", "2026-02-28");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const d = res.body.data;
  assert.deepEqual(d.range, {
    from: "2026-02-01",
    to: "2026-02-28",
    days: 28,
    timezone: "Europe/Malta",
  });
  assert.deepEqual(d.previousRange, { from: "2026-01-04", to: "2026-01-31", days: 28 });
  assert.equal(d.summary.revenue, 0);
  assert.equal(d.summary.deliveredOrders, 0);
  assert.equal(d.summary.unitsSold, 0);
  assert.equal(d.summary.averageOrderValue, null, "no orders: no average, not zero");
  assert.equal(d.summary.grossProfit, null, "no cost data: unavailable, not zero");
  assert.equal(d.summary.costOfGoods, null);
  assert.equal(d.daily.length, 28);
  assert.ok(d.daily.every((day: { revenue: number }) => day.revenue === 0));
  assert.deepEqual(d.products, []);
  assert.deepEqual(d.pending, { orders: 0, value: 0 });
});

// --- What counts as revenue ---------------------------------------------------------------------------

test("only delivered orders are revenue; open orders are pending value; cancelled and refunded are left out", async () => {
  const rice = { name: "Rice", price: 1000, qty: 2 }; // €20 subtotal, €5 delivery
  await insertOrder({
    lines: [rice],
    placedAt: "2026-03-10T09:00:00Z",
    deliveredAt: "2026-03-11T10:00:00Z",
  });
  for (const status of ["pending", "confirmed", "packed", "out_for_delivery"]) {
    await insertOrder({ lines: [rice], status, placedAt: "2026-03-12T09:00:00Z" });
  }
  await insertOrder({ lines: [rice], status: "cancelled", placedAt: "2026-03-13T09:00:00Z" });
  await insertOrder({
    lines: [rice],
    placedAt: "2026-03-14T09:00:00Z",
    deliveredAt: "2026-03-14T12:00:00Z",
    paymentStatus: "refunded",
  });

  const d = (await analytics("2026-03-01", "2026-03-31")).body.data;
  assert.equal(d.summary.deliveredOrders, 1);
  assert.equal(d.summary.revenue, 2500, "subtotal €20 + delivery €5");
  assert.equal(d.summary.productRevenue, 2000);
  assert.equal(d.summary.deliveryFees, 500);
  assert.equal(d.summary.unitsSold, 2, "only the delivered order's units");
  assert.equal(d.summary.averageOrderValue, 2500);
  assert.deepEqual(
    d.pending,
    { orders: 4, value: 4 * 2500 },
    "pending, confirmed, packed and out for delivery"
  );
  assert.deepEqual(d.cancelled, { orders: 1, value: 2500 });
  assert.equal(d.products.length, 1);
  assert.equal(d.products[0].units, 2);
});

test("revenue counts on the delivery day, not the day the order was placed", async () => {
  await insertOrder({
    lines: [{ name: "Dal", price: 1500, qty: 2 }],
    placedAt: "2026-02-27T09:00:00Z",
    deliveredAt: "2026-03-02T10:00:00Z",
  });
  assert.equal(
    (await analytics("2026-02-01", "2026-02-28")).body.data.summary.revenue,
    0,
    "placed in February"
  );
  assert.equal(
    (await analytics("2026-03-01", "2026-03-31")).body.data.summary.revenue,
    3000,
    "delivered in March"
  );
});

test("days follow Malta time, in winter (UTC+1) and summer (UTC+2)", async () => {
  const line = { name: "Tea", price: 2000, qty: 1 }; // €20 + €5 delivery
  // Winter: 31 January 23:30 UTC is 1 February 00:30 in Malta.
  await insertOrder({
    lines: [line],
    placedAt: "2026-01-31T20:00:00Z",
    deliveredAt: "2026-01-31T23:30:00Z",
  });
  // Winter: 31 January 22:59 UTC is still 31 January (23:59) in Malta.
  await insertOrder({
    lines: [line],
    placedAt: "2026-01-31T20:00:00Z",
    deliveredAt: "2026-01-31T22:59:00Z",
  });
  // Summer (after 29 March): 30 June 22:30 UTC is 1 July 00:30 in Malta.
  await insertOrder({
    lines: [line],
    placedAt: "2026-06-30T20:00:00Z",
    deliveredAt: "2026-06-30T22:30:00Z",
  });
  // Summer: 30 June 21:59 UTC is 30 June 23:59 in Malta.
  await insertOrder({
    lines: [line],
    placedAt: "2026-06-30T20:00:00Z",
    deliveredAt: "2026-06-30T21:59:00Z",
  });

  const jan = (await analytics("2026-01-01", "2026-01-31")).body.data;
  const feb = (await analytics("2026-02-01", "2026-02-28")).body.data;
  assert.equal(jan.summary.deliveredOrders, 1);
  assert.equal(feb.summary.deliveredOrders, 1);
  assert.equal(feb.daily[0].date, "2026-02-01");
  assert.equal(feb.daily[0].revenue, 2500, "counted on Malta's 1 February");
  assert.equal(jan.daily.at(-1).revenue, 2500, "counted on Malta's 31 January");
  assert.equal((await analytics("2026-06-01", "2026-06-30")).body.data.summary.deliveredOrders, 1);
  assert.equal((await analytics("2026-07-01", "2026-07-31")).body.data.summary.deliveredOrders, 1);
  // One-day range, inclusive of both ends.
  assert.equal((await analytics("2026-07-01", "2026-07-01")).body.data.summary.revenue, 2500);
});

test("free delivery from €30 is reflected: delivery fees are reported apart from product sales", async () => {
  await insertOrder({
    lines: [{ name: "Oil", price: 1500, qty: 2 }],
    placedAt: "2026-03-05T09:00:00Z",
    deliveredAt: "2026-03-05T12:00:00Z",
  }); // €30, free
  await insertOrder({
    lines: [{ name: "Oil", price: 1100, qty: 2 }],
    placedAt: "2026-03-06T09:00:00Z",
    deliveredAt: "2026-03-06T12:00:00Z",
  }); // €22 + €5
  const s = (await analytics("2026-03-01", "2026-03-31")).body.data.summary;
  assert.equal(s.productRevenue, 3000 + 2200);
  assert.equal(s.deliveryFees, 500);
  assert.equal(s.revenue, 3000 + 2200 + 500);
  assert.equal(s.averageOrderValue, Math.round((3000 + 2700) / 2));
});

// --- Products and gross profit --------------------------------------------------------------------------

test("best sellers rank by units, then revenue, using the price each order actually charged", async () => {
  // The same product sold at two prices (an offer, then the regular price): revenue uses each snapshot.
  await insertOrder({
    lines: [
      { name: "Ghee", price: 900, qty: 3 },
      { name: "Salt", price: 200, qty: 10 },
    ],
    placedAt: "2026-03-03T09:00:00Z",
    deliveredAt: "2026-03-03T12:00:00Z",
  });
  await insertOrder({
    lines: [
      { name: "Ghee", price: 1000, qty: 2 },
      { name: "Jeera", price: 500, qty: 5 },
    ],
    placedAt: "2026-03-04T09:00:00Z",
    deliveredAt: "2026-03-04T12:00:00Z",
  });
  const products = (await analytics("2026-03-01", "2026-03-31")).body.data.products;
  assert.deepEqual(
    products.map((p: { name: string; units: number; revenue: number }) => [
      p.name,
      p.units,
      p.revenue,
    ]),
    [
      ["Salt", 10, 2000],
      ["Ghee", 5, 3 * 900 + 2 * 1000],
      ["Jeera", 5, 2500],
    ],
    "Ghee and Jeera tie on units; Ghee has more revenue"
  );
  assert.equal(products.length, 3, "one row per product, never double-counted");
});

test("gross profit only where a cost was recorded; missing cost is unavailable, never zero", async () => {
  await insertOrder({
    lines: [
      { name: "Rice", price: 1500, qty: 2, cost: 1000 },
      { name: "Dal", price: 800, qty: 1 },
    ],
    placedAt: "2026-03-07T09:00:00Z",
    deliveredAt: "2026-03-07T12:00:00Z",
  });
  await insertOrder({
    lines: [{ name: "Rice", price: 1500, qty: 1 }],
    placedAt: "2026-03-08T09:00:00Z",
    deliveredAt: "2026-03-08T12:00:00Z",
  }); // older order, no cost
  const d = (await analytics("2026-03-01", "2026-03-31")).body.data;
  const rice = d.products.find((p: { name: string }) => p.name === "Rice");
  const dal = d.products.find((p: { name: string }) => p.name === "Dal");
  assert.deepEqual(
    [rice.units, rice.revenue, rice.costedUnits, rice.costOfGoods, rice.grossProfit],
    [3, 4500, 2, 2000, 1000],
    "profit on the 2 units with a cost: 2 × (15 − 10)"
  );
  assert.equal(dal.costOfGoods, null);
  assert.equal(dal.grossProfit, null);
  assert.equal(dal.costedUnits, 0);
  assert.equal(d.summary.costOfGoods, 2000);
  assert.equal(d.summary.grossProfit, 1000);
  assert.equal(d.summary.costedRevenue, 3000, "the revenue the profit figure covers");
  assert.equal(d.summary.productRevenue, 4500 + 800);
});

// --- Trends -------------------------------------------------------------------------------------------------

test("daily and monthly trends, and the previous period of the same length", async () => {
  const line = { name: "Tea", price: 2500, qty: 1 }; // €25 + €5
  await insertOrder({
    lines: [line],
    placedAt: "2026-02-10T09:00:00Z",
    deliveredAt: "2026-02-10T12:00:00Z",
  }); // previous period
  await insertOrder({
    lines: [line],
    placedAt: "2026-03-02T09:00:00Z",
    deliveredAt: "2026-03-02T12:00:00Z",
  });
  await insertOrder({
    lines: [line],
    placedAt: "2026-03-02T09:00:00Z",
    deliveredAt: "2026-03-02T15:00:00Z",
  });
  await insertOrder({
    lines: [line],
    placedAt: "2026-04-15T09:00:00Z",
    deliveredAt: "2026-04-15T12:00:00Z",
  });

  const d = (await analytics("2026-03-01", "2026-04-30")).body.data;
  assert.equal(d.range.days, 61);
  assert.deepEqual(d.previousRange, { from: "2025-12-30", to: "2026-02-28", days: 61 });
  assert.equal(d.previous.revenue, 3000);
  assert.equal(d.previous.deliveredOrders, 1);
  assert.deepEqual(d.monthly, [
    { month: "2026-03", revenue: 6000, deliveredOrders: 2, unitsSold: 2 },
    { month: "2026-04", revenue: 3000, deliveredOrders: 1, unitsSold: 1 },
  ]);
  assert.equal(d.daily.length, 61);
  assert.deepEqual(d.daily[1], {
    date: "2026-03-02",
    revenue: 6000,
    deliveredOrders: 2,
    previousRevenue: 0,
  });
  // Day 42 of the previous period is 10 February.
  const feb10 = d.daily.findIndex((_: unknown, i: number) => i === 42);
  assert.equal(d.daily[feb10].previousRevenue, 3000, "aligned by position in the period");
});

// --- Purchase cost capture and privacy ---------------------------------------------------------------

test("a product's purchase cost is admin-only and is captured on new order lines", async () => {
  const created = await api("POST", "/products", {
    cookie: adminCookie,
    body: {
      nameEn: "Cost Rice",
      nameNp: "चामल",
      price: 1500,
      unit: "1 kg",
      stock: 20,
      category: categoryId,
      costPrice: 1100,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const product = created.body.data.product;
  assert.equal(product.costPrice, 1100, "the admin sees it");

  const pub = await api("GET", `/products/${product.slug}`);
  assert.equal(pub.body.data.product.costPrice, undefined, "never in the shop's product page");
  const list = await api("GET", "/products?q=Cost");
  assert.ok(
    list.body.data.items.every((p: Record<string, unknown>) => !("costPrice" in p)),
    "nor in the shop list"
  );

  const placed = await api("POST", "/orders", {
    cookie: customerCookie,
    body: {
      items: [{ productId: product._id, qty: 2 }],
      delivery: {
        name: "Sita",
        phone: "+356 7912 3456",
        address: "12 Triq il-Kbira",
        locality: "Birkirkara",
      },
    },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  assert.equal(
    placed.body.data.order.items[0].costSnapshot,
    undefined,
    "not in the checkout response"
  );
  const mine = await api("GET", `/orders/${placed.body.data.order._id}`, {
    cookie: customerCookie,
  });
  assert.equal(
    mine.body.data.order.items[0].costSnapshot,
    undefined,
    "not in the customer's order"
  );
  const stored = await OrderModel.findById(placed.body.data.order._id).lean();
  assert.equal(stored?.items[0].costSnapshot, 1100, "stored for analytics");
  const adminView = await api("GET", `/admin/orders/${placed.body.data.order._id}`, {
    cookie: adminCookie,
  });
  assert.equal(adminView.body.data.order.items[0].costSnapshot, 1100);

  // Changing the cost later never rewrites the order's snapshot.
  assert.equal(
    (
      await api("PATCH", `/products/${product._id}`, {
        cookie: adminCookie,
        body: { costPrice: 1300 },
      })
    ).status,
    200
  );
  assert.equal(
    (await OrderModel.findById(placed.body.data.order._id).lean())?.items[0].costSnapshot,
    1100
  );
});

test("a product without a cost gives order lines without a cost snapshot; the cost can be cleared", async () => {
  const created = await api("POST", "/products", {
    cookie: adminCookie,
    body: {
      nameEn: "No Cost Dal",
      nameNp: "दाल",
      price: 1500,
      unit: "1 kg",
      stock: 20,
      category: categoryId,
    },
  });
  const product = created.body.data.product;
  assert.equal(product.costPrice, null, "unknown, not zero");
  for (const costPrice of [-5, 0, 12.5, "10"]) {
    const res = await api("PATCH", `/products/${product._id}`, {
      cookie: adminCookie,
      body: { costPrice },
    });
    assert.equal(res.status, 400, `costPrice ${costPrice}`);
  }
  const placed = await api("POST", "/orders", {
    cookie: customerCookie,
    body: {
      items: [{ productId: product._id, qty: 2 }],
      delivery: {
        name: "Sita",
        phone: "+356 7912 3456",
        address: "12 Triq il-Kbira",
        locality: "Birkirkara",
      },
    },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const stored = await OrderModel.findById(placed.body.data.order._id).lean();
  assert.equal("costSnapshot" in (stored?.items[0] ?? {}), false);
  assert.equal(
    (
      await api("PATCH", `/products/${product._id}`, {
        cookie: adminCookie,
        body: { costPrice: 900 },
      })
    ).status,
    200
  );
  const cleared = await api("PATCH", `/products/${product._id}`, {
    cookie: adminCookie,
    body: { costPrice: null },
  });
  assert.equal(cleared.body.data.product.costPrice, null);
});
