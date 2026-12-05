// End to end with the real mailer, the real schedule and a real (local) SMTP conversation: checkout
// answers without waiting for email, even when the mail server is slow, and the worker then delivers
// both emails and marks them sent. The SMTP server listens on 127.0.0.1 only; nothing leaves this machine.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createServer, type Server as NetServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const SMTP_DELAY_MS = 3_000;
let mongo: MongoMemoryReplSet;
let server: Server;
let smtp: NetServer;
const sockets: Socket[] = [];
const recipients: string[] = [];
let stopSchedule: () => void;

before(async () => {
  smtp = createServer((socket) => {
    sockets.push(socket);
    let inData = false;
    let buffer = "";
    socket.write("220 test.local ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let end: number;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            // A slow mail server: acceptance takes seconds.
            setTimeout(() => socket.write("250 2.0.0 queued\r\n"), SMTP_DELAY_MS);
          }
          continue;
        }
        const command = line.toUpperCase();
        if (command.startsWith("EHLO") || command.startsWith("HELO"))
          socket.write("250 test.local\r\n");
        else if (command.startsWith("MAIL FROM")) socket.write("250 ok\r\n");
        else if (command.startsWith("RCPT TO")) {
          recipients.push(/<([^>]+)>/.exec(line)?.[1] ?? line);
          socket.write("250 ok\r\n");
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (command === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => smtp.listen(0, "127.0.0.1", resolve));

  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    MONGODB_URI: mongo.getUri("test"),
    JWT_SECRET: "test-secret-".repeat(4),
    NODE_ENV: "test",
    LOG_LEVEL: "fatal",
    TRUST_PROXY_HOPS: "1",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String((smtp.address() as AddressInfo).port),
    MAIL_FROM: "shop@example.test",
    ORDER_NOTIFY_EMAIL: "owner-orders@example.test",
  });
  const { app } = await import("../src/app.js");
  const { connectDB } = await import("../src/config/db.js");
  const { startNotificationSchedule } =
    await import("../src/modules/notifications/notification.service.js");
  await connectDB();
  stopSchedule = startNotificationSchedule();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
});

after(async () => {
  stopSchedule();
  server.close();
  for (const socket of sockets) socket.destroy();
  smtp.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test("checkout answers before the email is delivered; the worker then sends both", async () => {
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const { CategoryModel } = await import("../src/modules/categories/category.model.js");
  const { ProductModel } = await import("../src/modules/products/product.model.js");
  const { NotificationModel } = await import("../src/modules/notifications/notification.model.js");
  const category = await CategoryModel.create({ name: "Rice", slug: "rice" });
  const product = await ProductModel.create({
    nameEn: "Basmati Rice",
    nameNp: "चामल",
    slug: "basmati-rice",
    price: 1250,
    unit: "5 kg",
    stock: 50,
    category: category._id,
  });
  const reg = await fetch(`${base}/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.6.0.1" },
    body: JSON.stringify({ username: "Ram", email: "ram@example.test", password: "Pass-word-123" }),
  });
  const cookie = reg.headers.getSetCookie()[0]?.split(";")[0] ?? "";

  const started = Date.now();
  const res = await fetch(`${base}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie, "x-forwarded-for": "10.6.0.2" },
    body: JSON.stringify({
      items: [{ productId: String(product._id), qty: 2, price: 1250 }],
      delivery: { name: "Ram", phone: "79123456", address: "1 Test Street", locality: "Valletta" },
    }),
  });
  const elapsed = Date.now() - started;
  assert.equal(res.status, 201);
  const orderId = (await res.json()).data.order._id;
  assert.ok(
    elapsed < SMTP_DELAY_MS,
    `checkout took ${elapsed} ms; it must not wait for the ${SMTP_DELAY_MS} ms mail server`
  );
  const atCheckout = await NotificationModel.find({ order: orderId }).lean();
  assert.ok(
    atCheckout.every((j) => j.status !== "sent"),
    "nothing was sent before checkout answered"
  );

  // Two emails, each accepted after 3 seconds.
  let jobs = atCheckout;
  for (let i = 0; i < 80 && !jobs.every((j) => j.status === "sent"); i++) {
    await new Promise((r) => setTimeout(r, 250));
    jobs = await NotificationModel.find({ order: orderId }).lean();
  }
  assert.deepEqual(jobs.map((j) => j.status).sort(), ["sent", "sent"]);
  assert.deepEqual(recipients.sort(), ["owner-orders@example.test", "ram@example.test"]);
});
