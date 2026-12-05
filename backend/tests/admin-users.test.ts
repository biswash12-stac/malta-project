// Admin customer view (read-only): GET /admin/users and GET /admin/users/:id. Only safe fields leave the
// server; customers and visitors are refused; search input is treated as text, not as a pattern.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { startAuthApp } from "./auth-test-app.js";

let t: Awaited<ReturnType<typeof startAuthApp>>;
let admin: InstanceType<typeof t.Client>;
let customer: InstanceType<typeof t.Client>;

const SAFE_FIELDS = [
  "_id",
  "createdAt",
  "email",
  "emailVerified",
  "role",
  "twoFactorEnabled",
  "username",
];

before(async () => {
  t = await startAuthApp();
  admin = new t.Client();
  assert.equal((await admin.register("boss@example.test")).status, 201);
  await t.UserModel.updateOne({ email: "boss@example.test" }, { role: "admin" });
  customer = new t.Client();
  assert.equal((await customer.register("sita.sharma@example.test")).status, 201);
  await t.UserModel.updateOne({ email: "sita.sharma@example.test" }, { username: "Sita Sharma" });
  for (const email of ["ram@example.test", "gita@example.test"]) {
    assert.equal((await new t.Client().register(email)).status, 201);
  }
});
after(async () => {
  await t.stop();
});

test("the admin lists users newest first, with safe fields only", async () => {
  const res = await admin.get("/admin/users");
  assert.equal(res.status, 200, res.raw);
  const { items, pagination } = res.body.data;
  assert.equal(pagination.total, 4);
  assert.deepEqual(
    items.map((u: { email: string }) => u.email),
    ["gita@example.test", "ram@example.test", "sita.sharma@example.test", "boss@example.test"]
  );
  for (const user of items) assert.deepEqual(Object.keys(user).sort(), SAFE_FIELDS);
  assert.ok(!/passwordHash|tokenVersion|passwordReset|twoFactorCode/.test(res.raw));
});

test("search by name or email, case-insensitive; a role filter; pagination", async () => {
  const byName = await admin.get("/admin/users?q=SITA");
  assert.deepEqual(
    byName.body.data.items.map((u: { username: string }) => u.username),
    ["Sita Sharma"]
  );
  const byEmail = await admin.get("/admin/users?q=ram%40example");
  assert.deepEqual(
    byEmail.body.data.items.map((u: { email: string }) => u.email),
    ["ram@example.test"]
  );
  const admins = await admin.get("/admin/users?role=admin");
  assert.deepEqual(
    admins.body.data.items.map((u: { email: string }) => u.email),
    ["boss@example.test"]
  );
  const page = await admin.get("/admin/users?role=customer&page=2&limit=2");
  assert.deepEqual(page.body.data.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });
});

test("search text is matched literally, never as a pattern", async () => {
  for (const q of [".*", "(a+)+$", "[", "sita|ram"]) {
    const res = await admin.get(`/admin/users?q=${encodeURIComponent(q)}`);
    assert.equal(res.status, 200, q);
    assert.equal(res.body.data.pagination.total, 0, q);
  }
});

test("invalid queries are refused", async () => {
  for (const query of ["role=owner", "q=", `q=${"x".repeat(101)}`, "limit=51", "email[$ne]=x"]) {
    const res = await admin.get(`/admin/users?${query}`);
    assert.equal(res.status, 400, query);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  }
});

test("a user's detail has their order count and latest orders", async () => {
  const sita = await t.UserModel.findOne({ email: "sita.sharma@example.test" }).lean();
  const orders = mongoose.connection.collection("orders");
  const base = Date.parse("2026-11-01T10:00:00Z");
  await orders.insertMany(
    Array.from({ length: 6 }, (_, i) => ({
      user: sita!._id,
      orderNumber: `NG-20261101-000${i + 1}`,
      total: 2500 + i,
      status: i === 5 ? "delivered" : "pending",
      createdAt: new Date(base + i * 60_000),
    }))
  );
  const res = await admin.get(`/admin/users/${sita!._id}`);
  assert.equal(res.status, 200, res.raw);
  const { user, orders: summary } = res.body.data;
  assert.deepEqual(Object.keys(user).sort(), SAFE_FIELDS);
  assert.equal(summary.count, 6);
  assert.equal(summary.recent.length, 5);
  assert.equal(summary.recent[0].orderNumber, "NG-20261101-0006", "newest first");
  assert.deepEqual(Object.keys(summary.recent[0]).sort(), [
    "_id",
    "createdAt",
    "orderNumber",
    "status",
    "total",
  ]);

  const ram = await t.UserModel.findOne({ email: "ram@example.test" }).lean();
  const none = await admin.get(`/admin/users/${ram!._id}`);
  assert.deepEqual(none.body.data.orders, { count: 0, recent: [] });
});

test("only admins can read users; unknown and invalid IDs are refused", async () => {
  assert.equal((await customer.get("/admin/users")).status, 403);
  assert.equal((await new t.Client().get("/admin/users")).status, 401);
  const someone = await t.UserModel.findOne({ email: "ram@example.test" }).lean();
  assert.equal((await customer.get(`/admin/users/${someone!._id}`)).status, 403);
  assert.equal((await admin.get(`/admin/users/${new mongoose.Types.ObjectId()}`)).status, 404);
  assert.equal((await admin.get("/admin/users/not-an-id")).status, 400);
});
