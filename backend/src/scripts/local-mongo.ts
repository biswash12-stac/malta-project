/**
 * Starts Malta's own local MongoDB for development (npm run db:local), separate from any other
 * MongoDB on this machine. A one-node replica set, because checkout and order-status changes use
 * transactions. Data lives on disk, so accounts, products and orders survive restarts.
 *
 * Safe to re-run: if the server is already up it only checks it. Listens on 127.0.0.1 only.
 * Overrides (optional): MALTA_MONGOD (path to mongod), MALTA_MONGO_DIR (data folder), MALTA_MONGO_PORT.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";

// The driver bundled with Mongoose (mongodb isn't a direct dependency).
const { MongoClient } = mongoose.mongo;

const MONGOD =
  process.env.MALTA_MONGOD ?? "C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe";
const ROOT = process.env.MALTA_MONGO_DIR ?? path.join(homedir(), "malta-mongo");
const PORT = Number(process.env.MALTA_MONGO_PORT ?? 27018);
const REPLICA_SET = "rs0";
const HOST = `127.0.0.1:${PORT}`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const connect = async () =>
  MongoClient.connect(`mongodb://${HOST}/?directConnection=true`, {
    serverSelectionTimeoutMS: 1500,
  });

const tryConnect = async () => {
  try {
    return await connect();
  } catch {
    return null;
  }
};

const startMongod = () => {
  if (!existsSync(MONGOD)) throw new Error(`mongod not found at ${MONGOD}. Set MALTA_MONGOD.`);
  const dataDir = path.join(ROOT, "data");
  mkdirSync(dataDir, { recursive: true });
  const config = path.join(ROOT, "mongod.cfg");
  if (!existsSync(config)) {
    writeFileSync(
      config,
      [
        "# Malta local development database. Written by backend/src/scripts/local-mongo.ts.",
        "storage:",
        `  dbPath: ${dataDir}`,
        "systemLog:",
        "  destination: file",
        "  logAppend: true",
        `  path: ${path.join(ROOT, "mongod.log")}`,
        "net:",
        `  port: ${PORT}`,
        "  bindIp: 127.0.0.1",
        "replication:",
        `  replSetName: ${REPLICA_SET}`,
        "",
      ].join("\n")
    );
  }
  // Detached, so it keeps running after this script and the terminal close.
  const out = openSync(path.join(ROOT, "mongod-console.log"), "a");
  const child = spawn(MONGOD, ["--config", config], {
    detached: true,
    stdio: ["ignore", out, out],
    windowsHide: true,
  });
  child.unref();
  console.log(`Started mongod (pid ${child.pid}) with data in ${dataDir}`);
};

const main = async () => {
  let client = await tryConnect();
  if (!client) {
    startMongod();
    for (let i = 0; i < 40 && !client; i++) {
      await sleep(500);
      client = await tryConnect();
    }
    if (!client)
      throw new Error(`mongod did not answer on ${HOST}. See ${path.join(ROOT, "mongod.log")}`);
  }

  try {
    const admin = client.db("admin");
    const hello = await admin.command({ hello: 1 });
    if (hello.setName && hello.setName !== REPLICA_SET) {
      throw new Error(
        `${HOST} runs replica set "${hello.setName}", not "${REPLICA_SET}". Not touching it.`
      );
    }
    if (!hello.setName) {
      try {
        await admin.command({
          replSetInitiate: { _id: REPLICA_SET, members: [{ _id: 0, host: HOST }] },
        });
        console.log(`Initialised replica set ${REPLICA_SET} on ${HOST}`);
      } catch (err) {
        // A server started without replication can't become a replica set: refuse instead of guessing.
        throw new Error(
          `${HOST} is not a "${REPLICA_SET}" replica set member: ${(err as Error).message}`
        );
      }
    }
    for (let i = 0; i < 40; i++) {
      if ((await admin.command({ hello: 1 })).isWritablePrimary) {
        console.log(`Malta MongoDB ready: ${HOST}, replica set ${REPLICA_SET}, data in ${ROOT}`);
        return;
      }
      await sleep(500);
    }
    throw new Error(`${HOST} did not become primary`);
  } finally {
    await client.close();
  }
};

main().catch((err: unknown) => {
  console.error((err as Error).message);
  process.exit(1);
});
