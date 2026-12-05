// ORDER_NOTIFY_EMAIL: required in production (new orders would otherwise reach nobody), optional in
// development, and checked to be an email address. Runs the real env.ts in a child process; dotenv is
// pointed at a missing file so no local .env can fill in a value.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";

const PRODUCTION = {
  NODE_ENV: "production",
  MONGODB_URI: "mongodb://127.0.0.1:1/unused",
  JWT_SECRET: "config-test-secret-".repeat(3),
  TWO_FACTOR_SECRET: "config-test-two-factor-".repeat(2),
  SMTP_HOST: "smtp.invalid",
  SMTP_PORT: "587",
  SMTP_USER: "user",
  SMTP_PASS: "pass",
  MAIL_FROM: "shop@example.test",
  GOOGLE_CLIENT_ID: "config-test",
  CLOUDINARY_CLOUD_NAME: "x",
  CLOUDINARY_API_KEY: "x",
  CLOUDINARY_API_SECRET: "x",
  TRUST_PROXY_HOPS: "1",
  CLIENT_URL: "https://shop.example.test",
};

const loadEnv = (vars: Record<string, string>) => {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    SystemRoot: process.env.SystemRoot ?? "",
    DOTENV_CONFIG_PATH: path.join(process.cwd(), "tests", "no-such.env"),
    ...vars,
  };
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "-e", "await import('./src/config/env.ts'); console.log('ENV OK')"],
    { env, encoding: "utf8", timeout: 60_000 }
  );
  return {
    ok: result.status === 0 && result.stdout.includes("ENV OK"),
    output: result.stdout + result.stderr,
  };
};

test("production refuses to start without an owner address, and starts with one", () => {
  const missing = loadEnv(PRODUCTION);
  assert.equal(missing.ok, false);
  assert.match(missing.output, /ORDER_NOTIFY_EMAIL/);

  const set = loadEnv({ ...PRODUCTION, ORDER_NOTIFY_EMAIL: "orders@example.test" });
  assert.equal(set.ok, true, set.output);
});

test("the address must look like an email; development may leave it empty", () => {
  const bad = loadEnv({ ...PRODUCTION, ORDER_NOTIFY_EMAIL: "not-an-address" });
  assert.equal(bad.ok, false);
  assert.match(bad.output, /ORDER_NOTIFY_EMAIL/);

  const dev = loadEnv({
    NODE_ENV: "development",
    MONGODB_URI: "mongodb://127.0.0.1:1/unused",
    JWT_SECRET: PRODUCTION.JWT_SECRET,
  });
  assert.equal(dev.ok, true, dev.output);
});
