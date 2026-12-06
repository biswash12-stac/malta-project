// GOOGLE_CLIENT_ID: optional, also in production. Without it Google sign-in is off (the service answers
// 503 GOOGLE_NOT_CONFIGURED, see google.test.ts) and the rest of the API must still start. Runs the
// real env.ts in a child process; dotenv is pointed at a missing file so no local .env can fill in a value.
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
  ORDER_NOTIFY_EMAIL: "orders@example.test",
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
    [
      "--import",
      "tsx",
      "-e",
      "const { env } = await import('./src/config/env.ts'); console.log('GOOGLE=' + JSON.stringify(env.GOOGLE_CLIENT_ID))",
    ],
    { env, encoding: "utf8", timeout: 60_000 }
  );
  return { ok: result.status === 0, output: result.stdout + result.stderr };
};

test("production starts without GOOGLE_CLIENT_ID, with Google sign-in off", () => {
  const result = loadEnv(PRODUCTION);
  assert.equal(result.ok, true, result.output);
  assert.match(result.output, /GOOGLE=""/);
});

test("production keeps a configured GOOGLE_CLIENT_ID", () => {
  const result = loadEnv({
    ...PRODUCTION,
    GOOGLE_CLIENT_ID: "client-123.apps.googleusercontent.com",
  });
  assert.equal(result.ok, true, result.output);
  assert.match(result.output, /GOOGLE="client-123\.apps\.googleusercontent\.com"/);
});
