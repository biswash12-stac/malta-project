// Order emails through a transactional outbox: the owner and customer notifications are written in the
// same transaction as the order, then sent by a worker that claims each job, retries with backoff and
// only marks a job sent when the mail server accepted it. A replica set, because orders use transactions.
// No real email: mailer.send is replaced, and every address is @example.test.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, mock, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { mailer, SendResult } from "../src/utils/mailer.js";
import { withShownPrices } from "./helpers/shown-prices.js";

// The mailer's own input type, so a change to its contract breaks this test's build.
type Mail = Parameters<typeof mailer.send>[0];

let mongo: MongoMemoryReplSet;
let server: Server;
let base: string;
let customerCookie: string;
let productId: string;
let cheapId: string;
let notifications: typeof import("../src/modules/notifications/notification.service.js");
let NotificationModel: typeof import("../src/modules/notifications/notification.model.js").NotificationModel;
let OrderModel: typeof import("../src/modules/orders/order.model.js").OrderModel;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let logger: typeof import("../src/utils/logger.js").logger;

const sent: Mail[] = [];
let behaviour: (mail: Mail) => Promise<SendResult> = async () => ({
  delivered: true,
  simulated: false,
});

const OWNER = "owner-orders@example.test";
const CUSTOMER = "sita@example.test";
let nextIp = 1;

const api = async (
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
) => {
  if (method === "POST" && path === "/orders") body = await withShownPrices(body);
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: {
      "x-forwarded-for": `10.7.${nextIp++ & 255}.1`,
      ...(body !== undefined && { "content-type": "application/json" }),
      cookie: customerCookie,
      ...headers,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
};
const delivery = {
  name: "Sita Sharma",
  phone: "+356 7912 3456",
  address: "12 Triq il-Kbira",
  locality: "Birkirkara",
  note: "Ring twice",
};
const placeOrder = (items: { productId: string; qty: number }[], key?: string) =>
  api("POST", "/orders", { items, delivery }, key ? { "idempotency-key": key } : {});

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("test");
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  process.env.TRUST_PROXY_HOPS = "1";
  process.env.ORDER_NOTIFY_EMAIL = OWNER;

  const { mailer } = await import("../src/utils/mailer.js");
  mock.method(mailer, "send", async (mail: Mail) => {
    const result = await behaviour(mail);
    if (result.delivered || result.simulated) sent.push(mail);
    return result;
  });
  const { app } = await import("../src/app.js");
  const { connectDB } = await import("../src/config/db.js");
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ OrderModel } = await import("../src/modules/orders/order.model.js"));
  ({ NotificationModel } = await import("../src/modules/notifications/notification.model.js"));
  notifications = await import("../src/modules/notifications/notification.service.js");
  ({ logger } = await import("../src/utils/logger.js"));
  await connectDB();

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const reg = await fetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.8.0.1" },
    body: JSON.stringify({ username: "Sita", email: CUSTOMER, password: "Pass-word-123" }),
  });
  assert.equal(reg.status, 201);
  customerCookie = reg.headers.getSetCookie()[0]?.split(";")[0] ?? "";

  const category = await CategoryModel.create({ name: "Rice", slug: "rice" });
  const make = (nameEn: string, price: number) =>
    ProductModel.create({
      nameEn,
      nameNp: "चामल",
      slug: nameEn.toLowerCase().replace(/ /g, "-"),
      price,
      unit: "5 kg",
      stock: 500,
      category: category._id,
    });
  productId = String((await make("Basmati Rice", 1250))._id);
  cheapId = String((await make("Salt", 100))._id);
});

after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  sent.length = 0;
  behaviour = async () => ({ delivered: true, simulated: false });
  await NotificationModel.deleteMany({});
});

const jobsFor = (orderId: string) =>
  NotificationModel.find({ order: orderId }).sort({ kind: 1 }).lean();
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

test("a placed order commits with exactly one owner and one customer job; nothing is sent during checkout", async () => {
  const res = await placeOrder([{ productId, qty: 2 }]);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const jobs = await jobsFor(res.body.data.order._id);
  assert.deepEqual(
    jobs.map((j) => [j.kind, j.status, j.attempts]),
    [
      ["order-customer", "pending", 0],
      ["order-owner", "pending", 0],
    ]
  );
  assert.equal(sent.length, 0, "checkout doesn't send or wait for email");
});

test("a refused order creates no jobs, and a retried checkout creates no duplicates", async () => {
  assert.equal(
    (await placeOrder([{ productId: cheapId, qty: 1 }])).status,
    400,
    "below the minimum"
  );
  assert.equal((await placeOrder([{ productId, qty: 10_000 }])).status, 400, "too many");
  assert.equal(await NotificationModel.countDocuments(), 0);

  const key = crypto.randomUUID();
  const first = await placeOrder([{ productId, qty: 2 }], key);
  const retry = await placeOrder([{ productId, qty: 2 }], key);
  assert.equal(first.status, 201);
  assert.equal(retry.body.data.order._id, first.body.data.order._id, "the same order");
  assert.equal(await NotificationModel.countDocuments(), 2);
});

test("the owner and the customer each get the stored order's details", async () => {
  const res = await placeOrder([{ productId, qty: 2 }]);
  const order = res.body.data.order;
  const result = await notifications.processDueNotifications();
  assert.deepEqual(result, { sent: 2, retrying: 0, failed: 0, skipped: 0, logged: 0 });

  const toOwner = sent.find((m) => m.to === OWNER);
  const toCustomer = sent.find((m) => m.to === CUSTOMER);
  assert.ok(toOwner && toCustomer, JSON.stringify(sent.map((m) => m.to)));
  for (const mail of [toOwner, toCustomer]) {
    assert.ok(mail.subject.includes(order.orderNumber), mail.subject);
    for (const part of [
      "2 × Basmati Rice (5 kg)",
      "€25.00",
      "€5.00",
      "€30.00",
      "Cash on delivery",
      "12 Triq il-Kbira",
      "Birkirkara",
    ]) {
      assert.ok(mail.text.includes(part), `${mail.to} missing ${part}`);
    }
  }
  assert.match(toOwner.subject, /^New order/);
  // The stored order is the source (checkout stores the phone without +356 and spaces).
  const stored = await OrderModel.findById(order._id).lean();
  assert.equal(stored?.delivery.phone, "79123456");
  assert.ok(
    toOwner.text.includes(`Phone: ${stored?.delivery.phone}`),
    "the owner gets the phone to deliver"
  );
  assert.ok(toOwner.text.includes(`Note: ${stored?.delivery.note}`), "and the delivery note");
  assert.ok(
    !toCustomer.text.includes(stored!.delivery.phone),
    "the customer's copy doesn't repeat contact details"
  );
  assert.ok(toOwner.text.includes(CUSTOMER), "the owner can reach the customer");
  assert.match(toCustomer.subject, /^Your order/);
  assert.ok(!/passwordHash|tokenVersion|_id|ObjectId/.test(toOwner.text + toCustomer.text));

  const jobs = await jobsFor(order._id);
  assert.ok(jobs.every((j) => j.status === "sent" && j.sentAt && j.attempts === 1));
  assert.equal((await OrderModel.findById(order._id).lean())?.total, 3000);
});

test("an SMTP failure keeps both jobs pending with a retry time, and never affects the order", async () => {
  behaviour = async () => {
    throw Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:587 user=secret"), {
      code: "ECONNECTION",
    });
  };
  const res = await placeOrder([{ productId, qty: 2 }]);
  assert.equal(res.status, 201);
  const result = await notifications.processDueNotifications();
  assert.deepEqual(result, { sent: 0, retrying: 2, failed: 0, skipped: 0, logged: 0 });

  const jobs = await jobsFor(res.body.data.order._id);
  for (const job of jobs) {
    assert.equal(job.status, "pending");
    assert.equal(job.attempts, 1);
    assert.equal(
      job.lastError,
      "ECONNECTION",
      "only a short code is stored, never the provider's message"
    );
    assert.ok(job.nextAttemptAt > new Date(), "retried later, not in a tight loop");
  }
  const mine = await api("GET", `/orders/${res.body.data.order._id}`);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.order.status, "pending", "the order is untouched");

  // Not due yet: a run now does nothing.
  assert.deepEqual(await notifications.processDueNotifications(), {
    sent: 0,
    retrying: 0,
    failed: 0,
    skipped: 0,
    logged: 0,
  });

  // The mail server is back; after the backoff both go out.
  behaviour = async () => ({ delivered: true, simulated: false });
  assert.deepEqual(await notifications.processDueNotifications({ now: later(2) }), {
    sent: 2,
    retrying: 0,
    failed: 0,
    skipped: 0,
    logged: 0,
  });
  assert.deepEqual(
    (await jobsFor(res.body.data.order._id)).map((j) => [j.status, j.attempts]),
    [
      ["sent", 2],
      ["sent", 2],
    ]
  );
});

test("a server that doesn't accept the recipient is a failure, not a delivery", async () => {
  behaviour = async () => ({ delivered: false, simulated: false });
  const res = await placeOrder([{ productId, qty: 2 }]);
  const result = await notifications.processDueNotifications();
  assert.equal(result.sent, 0);
  assert.equal(result.retrying, 2);
  assert.ok(
    (await jobsFor(res.body.data.order._id)).every(
      (j) => j.status === "pending" && j.lastError === "NOT_ACCEPTED"
    )
  );
});

test("repeated and parallel runs send each email exactly once", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  behaviour = async () => {
    await gate; // hold the first run's sends so the other runs overlap with it
    return { delivered: true, simulated: false };
  };
  await placeOrder([{ productId, qty: 2 }]);
  const runs = [
    notifications.processDueNotifications(),
    notifications.processDueNotifications(),
    notifications.processDueNotifications(),
  ];
  await new Promise((r) => setTimeout(r, 200));
  release();
  const results = await Promise.all(runs);
  assert.equal(
    results.reduce((n, r) => n + r.sent, 0),
    2
  );
  assert.equal(sent.length, 2);
  assert.deepEqual(await notifications.processDueNotifications({ now: later(60 * 24) }), {
    sent: 0,
    retrying: 0,
    failed: 0,
    skipped: 0,
    logged: 0,
  });
  assert.equal(sent.length, 2, "sent jobs are never sent again");
});

test("without an owner address the owner job is skipped and the customer still gets theirs", async () => {
  const res = await placeOrder([{ productId, qty: 2 }]);
  const result = await notifications.processDueNotifications({ ownerEmail: "" });
  assert.deepEqual(result, { sent: 1, retrying: 0, failed: 0, skipped: 1, logged: 0 });
  const jobs = await jobsFor(res.body.data.order._id);
  assert.deepEqual(
    jobs.map((j) => [j.kind, j.status]),
    [
      ["order-customer", "sent"],
      ["order-owner", "skipped"],
    ]
  );
  assert.deepEqual(
    sent.map((m) => m.to),
    [CUSTOMER]
  );
});

test("without SMTP (development) a job is recorded as logged, never as sent", async () => {
  behaviour = async () => ({ delivered: false, simulated: true });
  const res = await placeOrder([{ productId, qty: 2 }]);
  assert.deepEqual(await notifications.processDueNotifications(), {
    sent: 0,
    retrying: 0,
    failed: 0,
    skipped: 0,
    logged: 2,
  });
  assert.ok(
    (await jobsFor(res.body.data.order._id)).every((j) => j.status === "logged" && !j.sentAt)
  );
});

test("after the last attempt a job is marked failed and left alone", async () => {
  behaviour = async () => {
    throw new Error("down");
  };
  const res = await placeOrder([{ productId, qty: 2 }]);
  let now = new Date();
  for (let i = 0; i < notifications.MAX_ATTEMPTS; i++) {
    await notifications.processDueNotifications({ now });
    now = new Date(now.getTime() + 7 * 60 * 60_000); // past the longest backoff
  }
  const jobs = await jobsFor(res.body.data.order._id);
  assert.ok(
    jobs.every((j) => j.status === "failed" && j.attempts === notifications.MAX_ATTEMPTS),
    JSON.stringify(jobs.map((j) => [j.status, j.attempts]))
  );
  behaviour = async () => ({ delivered: true, simulated: false });
  assert.equal(
    (await notifications.processDueNotifications({ now })).sent,
    0,
    "failed jobs aren't retried automatically"
  );
});

test("a crashed worker's claim expires, so the job is sent by the next run", async () => {
  const res = await placeOrder([{ productId, qty: 2 }]);
  const orderId = res.body.data.order._id;
  // A worker claimed the customer job and died before sending.
  await NotificationModel.updateOne(
    { order: orderId, kind: "order-customer" },
    { $set: { claimedBy: "dead-worker", claimedUntil: new Date(Date.now() + 60_000) } }
  );
  assert.equal(
    (await notifications.processDueNotifications()).sent,
    1,
    "the claimed job is left alone while its claim lasts"
  );
  assert.equal(
    (await notifications.processDueNotifications({ now: later(2) })).sent,
    1,
    "then picked up"
  );
  assert.ok((await jobsFor(orderId)).every((j) => j.status === "sent"));
});

// --- Phase B regressions ------------------------------------------------------------------------

test("a slow batch can't leave a later job with an already-expired claim that a second worker steals", async () => {
  // Worker 1's clock moves on during a slow first send (3 minutes, longer than a claim lasts).
  let t0 = new Date();
  let clock1 = t0;
  let release!: () => void;
  const secondSendHeld = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  let secondSendStarted!: () => void;
  const inSecondSend = new Promise<void>((resolve) => (secondSendStarted = resolve));
  behaviour = async () => {
    calls++;
    if (calls === 1) clock1 = new Date(t0.getTime() + 3 * 60_000);
    if (calls === 2) {
      secondSendStarted();
      await secondSendHeld; // worker 1 is still sending its second job
    }
    return { delivered: true, simulated: false };
  };
  await placeOrder([{ productId, qty: 2 }]);
  // After the order: its jobs are due from the moment they were written.
  t0 = new Date();
  clock1 = t0;

  const worker1 = notifications.processDueNotifications({ now: t0, clock: () => clock1 });
  await inSecondSend;
  // Worker 2 starts while worker 1 is mid-send on the second job, one second after worker 1 claimed it.
  const later2 = new Date(t0.getTime() + 3 * 60_000 + 1_000);
  const worker2 = await notifications.processDueNotifications({ now: later2, clock: () => later2 });
  release();
  const first = await worker1;

  assert.equal(worker2.sent, 0, "worker 2 must not take a job worker 1 is still sending");
  assert.equal(first.sent, 2);
  assert.equal(sent.length, 2, "each email exactly once");
  assert.equal(new Set(sent.map((m) => m.to)).size, 2);
});

test("a worker that lost its claim before saving doesn't count the email as sent, and warns", async () => {
  const warn = mock.method(logger, "warn");
  try {
    const res = await placeOrder([{ productId, qty: 2 }]);
    const orderId = res.body.data.order._id;
    behaviour = async (mail) => {
      // Another worker takes over the customer job while this send is in flight.
      if (mail.to === CUSTOMER) {
        await NotificationModel.updateOne(
          { order: orderId, kind: "order-customer" },
          { $set: { claimedBy: "another-worker", claimedUntil: later(10) } }
        );
      }
      return { delivered: true, simulated: false };
    };
    const result = await notifications.processDueNotifications();
    assert.equal(result.sent, 1, "only the job this worker still owned counts");
    const lost = warn.mock.calls.find((c) => JSON.stringify(c.arguments).includes("claim"));
    assert.ok(lost, "a warning names the lost claim");
    assert.ok(JSON.stringify(lost.arguments).includes(orderId), "with the order id");
    const job = await NotificationModel.findOne({ order: orderId, kind: "order-customer" }).lean();
    assert.equal(job?.claimedBy, "another-worker", "the other worker's claim is left alone");
  } finally {
    warn.mock.restore();
  }
});

test("a cancelled order's waiting emails are skipped, not sent", async () => {
  const res = await placeOrder([{ productId, qty: 2 }]);
  const orderId = res.body.data.order._id;
  await OrderModel.updateOne({ _id: orderId }, { $set: { status: "cancelled" } });
  const result = await notifications.processDueNotifications();
  assert.deepEqual(result, { sent: 0, retrying: 0, failed: 0, skipped: 2, logged: 0 });
  assert.equal(sent.length, 0, "neither the customer nor the owner gets an order-received email");
  const jobs = await jobsFor(orderId);
  assert.ok(
    jobs.every(
      (j) => j.status === "skipped" && j.lastError === "ORDER_CANCELLED" && j.attempts === 0
    ),
    JSON.stringify(jobs.map((j) => [j.status, j.lastError, j.attempts]))
  );
});
