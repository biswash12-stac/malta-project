// R-09: checkout carries the unit price the customer was shown for each line. If any price changed,
// the order is refused (409 PRICES_CHANGED, old and new prices and the new totals) and nothing is
// reserved, so the customer confirms the new total by placing the order again with the new prices.
// The backend still prices the order itself; the shown price is only compared, never charged.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let cookie: string;
let categoryId: mongoose.Types.ObjectId;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;
let NotificationModel: typeof import("../src/modules/notifications/notification.model.js").NotificationModel;
let nextIp = 1;
let n = 0;

const delivery = {
  name: "Sita",
  phone: "79123456",
  address: "12 Triq il-Kbira",
  locality: "Birkirkara",
};
type Line = { productId: string; qty: number; price?: number };
const checkout = async (items: Line[], key?: string, extra: Record<string, unknown> = {}) => {
  const res = await fetch(`${base}/api/v1/orders`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
      "x-forwarded-for": `10.5.${nextIp++ & 255}.1`,
      ...(key && { "idempotency-key": key }),
    },
    body: JSON.stringify({ items, delivery, ...extra }),
  });
  return { status: res.status, body: await res.json() };
};
const product = async (price: number, stock = 50, offerPrice: number | null = null) => {
  const doc = await ProductModel.create({
    nameEn: `Product ${++n}`,
    nameNp: "सामान",
    slug: `product-${n}`,
    price,
    offerPrice,
    unit: "1 kg",
    stock,
    category: categoryId,
  });
  return String(doc._id);
};
const setPrice = (id: string, price: number) =>
  ProductModel.updateOne({ _id: id }, { $set: { price } });
const stockOf = async (id: string) => (await ProductModel.findById(id).lean())?.stock;
const counts = async () => ({
  orders: await OrderModel.countDocuments(),
  jobs: await NotificationModel.countDocuments(),
});

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    MONGODB_URI: mongo.getUri("test"),
    JWT_SECRET: "test-secret-".repeat(4),
    NODE_ENV: "test",
    LOG_LEVEL: "fatal",
    TRUST_PROXY_HOPS: "1",
  });
  const { app } = await import("../src/app.js");
  const { connectDB } = await import("../src/config/db.js");
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ OrderModel } = await import("../src/modules/orders/order.model.js"));
  ({ NotificationModel } = await import("../src/modules/notifications/notification.model.js"));
  await connectDB();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const reg = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.4.0.1" },
    body: JSON.stringify({
      username: "Sita",
      email: "sita-prices@example.test",
      password: "Pass-word-123",
    }),
  });
  cookie = reg.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  categoryId = (await CategoryModel.create({ name: "Rice", slug: "rice" }))._id;
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("unchanged prices: the order is placed at the server's prices", async () => {
  const id = await product(1250);
  const res = await checkout([{ productId: id, qty: 2, price: 1250 }]);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.order.total, 2500 + 500);
});

test("an increase is refused with old and new prices and the new totals; nothing is reserved", async () => {
  const id = await product(1250);
  await setPrice(id, 1500);
  const before = await counts();
  const res = await checkout([{ productId: id, qty: 2, price: 1250 }]);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "PRICES_CHANGED");
  assert.deepEqual(res.body.error.details, {
    items: [{ productId: id, shownPrice: 1250, currentPrice: 1500 }],
    subtotal: 3000,
    deliveryFee: 0,
    total: 3000,
  });
  assert.deepEqual(await counts(), before, "no order and no email jobs");
  assert.equal(await stockOf(id), 50, "no stock reserved");
});

test("a decrease also needs confirmation, and an offer counts as the price", async () => {
  const id = await product(2000, 50, 1800);
  const res = await checkout([{ productId: id, qty: 2, price: 2000 }]);
  assert.equal(res.status, 409);
  assert.deepEqual(res.body.error.details.items, [
    { productId: id, shownPrice: 2000, currentPrice: 1800 },
  ]);
  assert.equal(res.body.error.details.total, 3600);
});

test("several changed lines are all listed; an unchanged line isn't", async () => {
  const a = await product(1000);
  const b = await product(1100);
  const same = await product(900);
  await setPrice(a, 1200);
  await setPrice(b, 1000);
  const res = await checkout([
    { productId: a, qty: 1, price: 1000 },
    { productId: b, qty: 1, price: 1100 },
    { productId: same, qty: 1, price: 900 },
  ]);
  assert.equal(res.status, 409);
  const listed = res.body.error.details.items.map((i: { productId: string }) => i.productId).sort();
  assert.deepEqual(listed, [a, b].sort());
});

test("unavailable or short stock is reported first (existing ITEMS_UNAVAILABLE), not as a price change", async () => {
  const gone = await product(1250, 0);
  await setPrice(gone, 1400);
  const res = await checkout([{ productId: gone, qty: 2, price: 1250 }]);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "ITEMS_UNAVAILABLE");
  const short = await product(1250, 1);
  const res2 = await checkout([{ productId: short, qty: 3, price: 1250 }]);
  assert.equal(res2.body.error.code, "ITEMS_UNAVAILABLE");
  assert.deepEqual(res2.body.error.details.items, [{ productId: short, available: 1 }]);
});

test("rejecting means no order; confirming with the new prices places it with the same checkout key", async () => {
  const id = await product(1250);
  await setPrice(id, 1500);
  const key = crypto.randomUUID();
  const first = await checkout([{ productId: id, qty: 2, price: 1250 }], key);
  assert.equal(first.body.error.code, "PRICES_CHANGED");
  assert.equal(
    await OrderModel.countDocuments({ "items.productId": id }),
    0,
    "nothing until the customer confirms"
  );

  const confirmed = await checkout([{ productId: id, qty: 2, price: 1500 }], key);
  assert.equal(confirmed.status, 201, "a refused attempt doesn't use up the key");
  assert.equal(confirmed.body.data.order.total, 3000);

  const repeat = await checkout([{ productId: id, qty: 2, price: 1500 }], key);
  assert.equal(
    repeat.body.data.order._id,
    confirmed.body.data.order._id,
    "a double submit places one order"
  );
  assert.equal(await OrderModel.countDocuments({ "items.productId": id }), 1);
});

test("a price that changes again after confirming must be confirmed again", async () => {
  const id = await product(1250);
  await setPrice(id, 1500);
  const key = crypto.randomUUID();
  const first = await checkout([{ productId: id, qty: 2, price: 1250 }], key);
  assert.equal(first.body.error.details.items[0].currentPrice, 1500);
  await setPrice(id, 1600); // changes while the customer reads the new total
  const second = await checkout([{ productId: id, qty: 2, price: 1500 }], key);
  assert.equal(second.status, 409);
  assert.deepEqual(second.body.error.details.items, [
    { productId: id, shownPrice: 1500, currentPrice: 1600 },
  ]);
  const third = await checkout([{ productId: id, qty: 2, price: 1600 }], key);
  assert.equal(third.status, 201);
  assert.equal(third.body.data.order.total, 3200);
});

test("the API can't be used to skip confirmation or to set prices", async () => {
  const id = await product(1250);
  const before = await counts();
  for (const [items, extra] of [
    [[{ productId: id, qty: 2 }], {}], // no shown price
    [[{ productId: id, qty: 2, price: "1250" }], {}],
    [[{ productId: id, qty: 2, price: -1 }], {}],
    [[{ productId: id, qty: 2, price: 12.5 }], {}],
    [[{ productId: id, qty: 2, price: 1250 }], { total: 100 }], // client totals are refused, as before
  ] as const) {
    const res = await checkout(items as unknown as Line[], undefined, extra);
    assert.equal(res.status, 400, JSON.stringify({ items, extra }));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  }
  // A lower "shown" price is never charged: it's a mismatch, not a discount.
  const cheap = await checkout([{ productId: id, qty: 2, price: 1 }]);
  assert.equal(cheap.status, 409);
  assert.equal(cheap.body.error.code, "PRICES_CHANGED");
  assert.deepEqual(await counts(), before);
});
