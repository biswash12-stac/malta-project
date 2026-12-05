// Customer order editing and cancellation (client decision 2026-11-22): own orders only, status
// pending, within 60 minutes of placing. Prices stay the checkout prices; totals, delivery fee and
// stock are worked out by the server inside one transaction.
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
let otherCookie: string;
let categoryId: string;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;

let nextIp = 1;
let productCount = 0;
const delivery = {
  name: "Sita",
  phone: "+356 7912 3456",
  address: "12 Triq il-Kbira",
  locality: "Birkirkara",
};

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

const register = async (email: string) => {
  const res = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.200.${nextIp++ & 255}.9`,
    },
    body: JSON.stringify({ username: "Test", email, password: "Password-123" }),
  });
  assert.equal(res.status, 201);
  return res.headers.getSetCookie()[0]?.split(";")[0] ?? "";
};

const makeProduct = (overrides: Record<string, unknown> = {}) => {
  const n = ++productCount;
  return ProductModel.create({
    nameEn: `Lentils ${n}`,
    nameNp: "दाल",
    slug: `lentils-${n}`,
    price: 1000,
    unit: "1 kg",
    stock: 10,
    category: categoryId,
    ...overrides,
  });
};
const stockOf = async (id: unknown) => (await ProductModel.findById(id).lean())?.stock;

// An order of 2 × product A (€10 each) and 1 × product B (€10): subtotal €30, free delivery.
const placeTwo = async (cookie = customerCookie) => {
  const a = await makeProduct();
  const b = await makeProduct();
  const res = await api("POST", "/orders", {
    cookie,
    body: {
      items: [
        { productId: String(a._id), qty: 2 },
        { productId: String(b._id), qty: 1 },
      ],
      delivery,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { order: res.body.data.order, a, b };
};

const edit = (id: string, body: unknown, cookie = customerCookie) =>
  api("PATCH", `/orders/${id}`, { body, cookie });
const cancel = (id: string, cookie = customerCookie) =>
  api("POST", `/orders/${id}/cancel`, { cookie });
const adminStatus = (id: string, status: string) =>
  api("PATCH", `/admin/orders/${id}/status`, { body: { status }, cookie: adminCookie });
const ageOrder = (id: string, minutes: number) =>
  OrderModel.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { createdAt: new Date(Date.now() - minutes * 60_000) } }
  );
const items = (...pairs: [unknown, number][]) =>
  pairs.map(([p, qty]) => ({ productId: String(p), qty }));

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
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  customerCookie = await register("customer@example.com");
  otherCookie = await register("other@example.com");
  adminCookie = await register("admin@example.com");
  await UserModel.updateOne({ email: "admin@example.com" }, { role: "admin" });
  categoryId = String((await CategoryModel.create({ name: "Pantry", slug: "pantry" }))._id);
});
after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("a new pending order says until when it can be changed; others say null", async () => {
  const { order } = await placeTwo();
  const until = new Date(order.editableUntil).getTime();
  const expected = new Date(order.createdAt).getTime() + 60 * 60_000;
  assert.ok(Math.abs(until - expected) < 1000, "60 minutes after placing");

  await ageOrder(order._id, 61);
  assert.equal(
    (await api("GET", `/orders/${order._id}`, { cookie: customerCookie })).body.data.order
      .editableUntil,
    null
  );

  const confirmed = await placeTwo();
  await adminStatus(confirmed.order._id, "confirmed");
  assert.equal(
    (await api("GET", `/orders/${confirmed.order._id}`, { cookie: customerCookie })).body.data.order
      .editableUntil,
    null
  );
});

test("changing quantities adjusts stock both ways and recomputes the totals on the server", async () => {
  const { order, a, b } = await placeTwo();
  assert.equal(await stockOf(a._id), 8);
  assert.equal(await stockOf(b._id), 9);

  const more = await edit(order._id, { items: items([a._id, 4], [b._id, 1]) });
  assert.equal(more.status, 200, JSON.stringify(more.body));
  const o = more.body.data.order;
  assert.equal(await stockOf(a._id), 6, "two more taken");
  assert.equal(o.subtotal, 5000);
  assert.equal(o.deliveryFee, 0);
  assert.equal(o.total, 5000);
  assert.equal(o.items.find((i: any) => i.productId === String(a._id)).qty, 4);

  const fewer = await edit(order._id, { items: items([a._id, 1], [b._id, 1]) });
  assert.equal(fewer.status, 200);
  assert.equal(await stockOf(a._id), 9, "three returned");
  assert.equal(fewer.body.data.order.subtotal, 2000);
  assert.equal(fewer.body.data.order.deliveryFee, 500, "below €30 the delivery fee comes back");
  assert.equal(fewer.body.data.order.total, 2500);
});

test("each line keeps the price charged at checkout, even if the shop price changed", async () => {
  const { order, a, b } = await placeTwo();
  await ProductModel.updateOne({ _id: a._id }, { $set: { price: 9999 } });
  const res = await edit(order._id, { items: items([a._id, 3], [b._id, 1]) });
  assert.equal(res.status, 200);
  const line = res.body.data.order.items.find((i: any) => i.productId === String(a._id));
  assert.equal(line.priceSnapshot, 1000);
  assert.equal(res.body.data.order.subtotal, 4000);
});

test("removing a product returns all of its stock; removing every product is refused", async () => {
  const { order, a, b } = await placeTwo();
  const res = await edit(order._id, { items: items([a._id, 2]) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.order.items.length, 1);
  assert.equal(await stockOf(b._id), 10, "the removed product's stock is back");

  const empty = await edit(order._id, { items: [] });
  assert.equal(empty.status, 400, "cancel is the way to remove everything");
  assert.equal(await stockOf(a._id), 8);
});

test("only products already in the order can be changed, and the client can't send prices", async () => {
  const { order, a } = await placeTwo();
  const stranger = await makeProduct();
  const added = await edit(order._id, { items: items([a._id, 2], [stranger._id, 1]) });
  assert.equal(added.status, 400);
  assert.equal(await stockOf(stranger._id), 10);

  for (const body of [
    { items: [{ productId: String(a._id), qty: 2, priceSnapshot: 1 }] },
    { total: 1 },
    { status: "cancelled" },
    { delivery: { name: "Someone Else" } },
    { delivery: { note: "x" } },
  ]) {
    const res = await edit(order._id, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  }
});

test("bad quantities, ids and contact details are rejected and change nothing", async () => {
  const { order, a, b } = await placeTwo();
  const bad = [
    {},
    { items: items([a._id, 0], [b._id, 1]) },
    { items: items([a._id, 100], [b._id, 1]) },
    { items: [{ productId: String(a._id), qty: 1.5 }] },
    { items: [{ productId: "not-an-id", qty: 1 }] },
    { items: items([a._id, 1], [a._id, 2]) },
    { delivery: {} },
    { delivery: { phone: "abc" } },
    { delivery: { address: "   " } },
    { delivery: { locality: "" } },
  ];
  for (const body of bad)
    assert.equal((await edit(order._id, body)).status, 400, JSON.stringify(body));
  const now = (await api("GET", `/orders/${order._id}`, { cookie: customerCookie })).body.data
    .order;
  assert.equal(now.total, 3000);
  assert.equal(await stockOf(a._id), 8);
  const notFound = await edit(new mongoose.Types.ObjectId().toString(), {
    delivery: { locality: "Mosta" },
  });
  assert.equal(notFound.status, 404);
});

test("the order's phone, address and locality can be corrected; the name and the profile can't", async () => {
  const { order } = await placeTwo();
  const res = await edit(order._id, {
    delivery: { phone: "+356 9912 3456", address: "3 Triq San Pawl", locality: "Mosta" },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const d = res.body.data.order.delivery;
  assert.equal(d.phone, "99123456", "normalised like at checkout");
  assert.equal(d.address, "3 Triq San Pawl");
  assert.equal(d.locality, "Mosta");
  assert.equal(d.name, "Sita");
  const me = await api("GET", "/auth/me", { cookie: customerCookie });
  assert.ok(!("phone" in me.body.data.user) && !("address" in me.body.data.user));
});

test("asking for more than is in stock, or for a product no longer sold, rolls back the whole edit", async () => {
  const { order, a, b } = await placeTwo();
  await ProductModel.updateOne({ _id: b._id }, { $set: { stock: 0 } });
  const res = await edit(order._id, { items: items([a._id, 1], [b._id, 3]) });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "ITEMS_UNAVAILABLE");
  assert.equal(await stockOf(a._id), 8, "the decrease for A was rolled back too");
  assert.equal(await stockOf(b._id), 0);

  await ProductModel.updateOne({ _id: a._id }, { $set: { isActive: false } });
  assert.equal(
    (await edit(order._id, { items: items([a._id, 3], [b._id, 1]) })).status,
    409,
    "hidden: no more"
  );
  const fewer = await edit(order._id, { items: items([a._id, 1], [b._id, 1]) });
  assert.equal(fewer.status, 200, "but fewer of a hidden product is fine");
  assert.equal(await stockOf(a._id), 9);
});

test("an edit below the €20 minimum is refused and changes nothing", async () => {
  const { order, a, b } = await placeTwo();
  const res = await edit(order._id, { items: items([a._id, 1]) });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "MINIMUM_ORDER_NOT_MET");
  assert.equal(await stockOf(a._id), 8);
  assert.equal(await stockOf(b._id), 9);
});

test("after 60 minutes, or once confirmed, the customer can neither edit nor cancel", async () => {
  const late = await placeTwo();
  await ageOrder(late.order._id, 61);
  const lateEdit = await edit(late.order._id, { delivery: { locality: "Mosta" } });
  assert.equal(lateEdit.status, 409);
  assert.equal(lateEdit.body.error.code, "ORDER_NOT_EDITABLE");
  assert.equal(lateEdit.body.error.details.reason, "expired");
  assert.equal((await cancel(late.order._id)).status, 409);
  assert.equal(await stockOf(late.a._id), 8);

  const confirmed = await placeTwo();
  await adminStatus(confirmed.order._id, "confirmed");
  const r = await cancel(confirmed.order._id);
  assert.equal(r.status, 409);
  assert.equal(r.body.error.details.reason, "status");
  assert.equal(
    (await edit(confirmed.order._id, { items: items([confirmed.a._id, 1], [confirmed.b._id, 1]) }))
      .status,
    409
  );
  assert.equal(await stockOf(confirmed.a._id), 8);
});

test("another customer's order can't be seen, edited or cancelled; a visitor gets 401", async () => {
  const { order, a } = await placeTwo();
  assert.equal((await api("GET", `/orders/${order._id}`, { cookie: otherCookie })).status, 404);
  assert.equal(
    (await edit(order._id, { delivery: { locality: "Mosta" } }, otherCookie)).status,
    404
  );
  assert.equal((await cancel(order._id, otherCookie)).status, 404);
  assert.equal((await api("POST", `/orders/${order._id}/cancel`)).status, 401);
  assert.equal(await stockOf(a._id), 8);
  const still = (await api("GET", `/orders/${order._id}`, { cookie: customerCookie })).body.data
    .order;
  assert.equal(still.status, "pending");
  assert.equal(still.delivery.locality, "Birkirkara");
});

test("cancelling returns every item's stock exactly once and is recorded", async () => {
  const { order, a, b } = await placeTwo();
  const res = await cancel(order._id);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.order.status, "cancelled");
  assert.equal(res.body.data.order.editableUntil, null);
  assert.deepEqual(
    res.body.data.order.statusHistory.map((h: any) => h.status),
    ["pending", "cancelled"]
  );
  assert.equal(await stockOf(a._id), 10);
  assert.equal(await stockOf(b._id), 10);

  const again = await cancel(order._id);
  assert.equal(again.status, 409);
  assert.equal(await stockOf(a._id), 10, "no second return");

  const adminView = (await api("GET", `/admin/orders/${order._id}`, { cookie: adminCookie })).body
    .data.order;
  const last = adminView.statusHistory.at(-1);
  assert.equal(last.status, "cancelled");
  assert.match(last.note, /customer/i);
});

test("customer edits are kept in the admin's order history, not in the customer's timeline", async () => {
  const { order, a, b } = await placeTwo();
  await edit(order._id, { items: items([a._id, 3], [b._id, 1]) });
  await edit(order._id, { delivery: { locality: "Mosta" } });
  const adminView = (await api("GET", `/admin/orders/${order._id}`, { cookie: adminCookie })).body
    .data.order;
  const notes = adminView.statusHistory.map((h: any) => h.note).join(" | ");
  assert.match(notes, /items/i);
  assert.match(notes, /delivery/i);
  const mine = (await api("GET", `/orders/${order._id}`, { cookie: customerCookie })).body.data
    .order;
  assert.deepEqual(
    mine.statusHistory.map((h: any) => h.status),
    ["pending"]
  );
  assert.ok(!("note" in mine.statusHistory[0]));
});

test("parallel cancels return stock once", async () => {
  const { order, a } = await placeTwo();
  const results = await Promise.all([cancel(order._id), cancel(order._id), cancel(order._id)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal(await stockOf(a._id), 10);
});

test("a customer cancel racing an admin confirm: exactly one wins, and stock matches the result", async () => {
  for (let i = 0; i < 3; i++) {
    const { order, a } = await placeTwo();
    const [c, s] = await Promise.all([cancel(order._id), adminStatus(order._id, "confirmed")]);
    assert.deepEqual([c.status, s.status].sort(), [200, 409]);
    const final = (await OrderModel.findById(order._id).lean())?.status;
    assert.equal(await stockOf(a._id), final === "cancelled" ? 10 : 8, `final ${final}`);
  }
});

test("parallel edits and an edit racing a cancel leave stock equal to what the order holds", async () => {
  const { order, a, b } = await placeTwo();
  const results = await Promise.all([
    edit(order._id, { items: items([a._id, 5], [b._id, 1]) }),
    edit(order._id, { items: items([a._id, 1], [b._id, 2]) }),
    edit(order._id, { items: items([a._id, 3], [b._id, 3]) }),
  ]);
  assert.ok(
    results.every((r) => r.status === 200),
    JSON.stringify(results.map((r) => r.status))
  );
  const o = await OrderModel.findById(order._id).lean();
  const qty = (id: unknown) => o!.items.find((i) => String(i.productId) === String(id))?.qty ?? 0;
  assert.equal(await stockOf(a._id), 10 - qty(a._id));
  assert.equal(await stockOf(b._id), 10 - qty(b._id));

  const second = await placeTwo();
  const [e, c] = await Promise.all([
    edit(second.order._id, { items: items([second.a._id, 6], [second.b._id, 1]) }),
    cancel(second.order._id),
  ]);
  assert.equal(c.status, 200);
  assert.ok([200, 409].includes(e.status));
  assert.equal(
    await stockOf(second.a._id),
    10,
    "after the cancel all stock is back, whatever the order"
  );
  assert.equal(await stockOf(second.b._id), 10);
});
