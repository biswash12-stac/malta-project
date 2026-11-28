import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { isLoopbackMongoUri } from "../src/config/local-db.js";

test("a database on this machine counts as local", () => {
  for (const uri of [
    "mongodb://127.0.0.1:27018/malta_dev?replicaSet=rs0",
    "mongodb://localhost:27017/malta_dev",
    "mongodb://LOCALHOST/malta_dev",
    "mongodb://[::1]:27018/malta_dev",
    "mongodb://127.0.0.1:27018,localhost:27019/malta_dev?replicaSet=rs0",
    "mongodb://dev:secret@127.0.0.1:27018/malta_dev",
  ]) {
    assert.equal(isLoopbackMongoUri(uri), true, uri);
  }
});

test("Atlas, remote hosts and look-alikes are not local", () => {
  for (const uri of [
    "mongodb+srv://user:pw@cluster0.example.mongodb.net/malta",
    "mongodb://db.example.com:27017/malta_dev",
    "mongodb://10.0.0.5:27017/malta_dev",
    "mongodb://127.0.0.1.example.com:27017/malta_dev",
    "mongodb://localhost.example.com/malta_dev",
    "mongodb://127.0.0.1:27018,db.example.com:27017/malta_dev?replicaSet=rs0",
    "mongodb://127.0.0.1@db.example.com:27017/malta_dev",
    "mongodb:///malta_dev",
    "not a uri",
  ]) {
    assert.equal(isLoopbackMongoUri(uri), false, uri);
  }
});

// Loads only the configuration in a child process: nothing connects to any database.
const loadEnv = (env: Record<string, string>) =>
  spawnSync(process.execPath, ["--import", "tsx", "-e", "await import('./src/config/env.ts')"], {
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: "/nonexistent/.env",
      NODE_ENV: "development",
      JWT_SECRET: "test-secret-".repeat(4),
      ...env,
    },
    encoding: "utf8",
  });

test("with LOCAL_DB_ONLY, the configuration refuses a database that isn't on this machine", () => {
  const result = loadEnv({
    LOCAL_DB_ONLY: "true",
    MONGODB_URI: "mongodb+srv://user:pw@cluster0.example.mongodb.net/malta",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /LOCAL_DB_ONLY/);
  assert.doesNotMatch(result.stderr, /user:pw/, "the connection string must not be printed");
});

test("with LOCAL_DB_ONLY, a database on this machine is accepted", () => {
  const result = loadEnv({
    LOCAL_DB_ONLY: "true",
    MONGODB_URI: "mongodb://127.0.0.1:27018/malta_dev",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("without LOCAL_DB_ONLY, a remote database is still allowed (production uses Atlas)", () => {
  const result = loadEnv({
    MONGODB_URI: "mongodb+srv://user:pw@cluster0.example.mongodb.net/malta",
  });
  assert.equal(result.status, 0, result.stderr);
});
