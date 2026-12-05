// mailer.send reports "delivered" only when a real SMTP server accepted the recipient. A minimal SMTP
// server on 127.0.0.1 answers like a real one: it accepts @example.test and refuses anything else with
// 550, so nodemailer's own accepted/rejected lists are what's being checked. Nothing leaves this machine.
import assert from "node:assert/strict";
import { createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

let smtp: Server;
const sockets: Socket[] = [];
const received: string[] = [];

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
            socket.write("250 2.0.0 queued\r\n");
          }
          continue;
        }
        const command = line.toUpperCase();
        if (command.startsWith("EHLO") || command.startsWith("HELO"))
          socket.write("250 test.local\r\n");
        else if (command.startsWith("MAIL FROM")) socket.write("250 2.1.0 ok\r\n");
        else if (command.startsWith("RCPT TO")) {
          const ok = /@example\.test>/i.test(line);
          if (ok) received.push(line);
          socket.write(ok ? "250 2.1.5 ok\r\n" : "550 5.1.1 no such user\r\n");
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (command === "QUIT") socket.end("221 bye\r\n");
        else if (command === "RSET" || command === "NOOP") socket.write("250 ok\r\n");
        else socket.write("502 not implemented\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => smtp.listen(0, "127.0.0.1", resolve));

  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String((smtp.address() as AddressInfo).port);
  process.env.MAIL_FROM = "shop@example.test";
});

after(() => {
  for (const socket of sockets) socket.destroy();
  smtp.close();
});

test("an accepted recipient is delivered; a refused one is not, and nothing is simulated", async () => {
  const { mailer } = await import("../src/utils/mailer.js");
  const ok = await mailer.send({ to: "owner@example.test", subject: "New order", text: "Hello" });
  assert.deepEqual(ok, { delivered: true, simulated: false });
  assert.equal(received.length, 1);

  // The server refuses the only recipient: nodemailer rejects the send, so it can't count as delivered.
  await assert.rejects(
    mailer.send({ to: "someone@elsewhere.invalid", subject: "New order", text: "Hello" })
  );
});
